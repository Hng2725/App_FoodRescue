import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppError } from "../../common/errors/app-error";
import type {
  SignedStorageUrl,
  StorageGateway,
  StoredObjectMetadata,
} from "./storage.gateway";

const SIGNATURES: Record<string, Buffer> = {
  "image/jpeg": Buffer.from([0xff, 0xd8, 0xff]),
  "image/png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  "image/webp": Buffer.from("RIFF"),
  "application/pdf": Buffer.from("%PDF-"),
};

type SignaturePurpose = "upload" | "download";

@Injectable()
export class LocalStorageGateway implements StorageGateway {
  readonly providerName = "local";
  private readonly baseDir = resolve(process.cwd(), ".local-storage");

  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  isEnabled(): boolean {
    const nodeEnv = this.config.get<string>("NODE_ENV") ?? "development";
    const supabaseUrl = this.config.get<string>("SUPABASE_URL");
    const supabaseKey = this.config.get<string>("SUPABASE_SERVICE_ROLE_KEY");
    return nodeEnv !== "production" && (!supabaseUrl || !supabaseKey);
  }

  async createSignedUpload(
    bucket: string,
    objectKey: string,
    requestOrigin?: string,
  ): Promise<SignedStorageUrl> {
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const sig = this.sign("upload", bucket, objectKey, expiresAt.getTime());
    const url = this.buildUrl(requestOrigin, bucket, objectKey, expiresAt.getTime(), sig);
    return { url, token: sig, expiresAt };
  }

  async createSignedDownload(
    bucket: string,
    objectKey: string,
    expiresInSeconds: number,
    requestOrigin?: string,
  ): Promise<SignedStorageUrl> {
    const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
    const sig = this.sign("download", bucket, objectKey, expiresAt.getTime());
    const url = this.buildUrl(requestOrigin, bucket, objectKey, expiresAt.getTime(), sig);
    return { url, expiresAt };
  }

  verifySignature(
    purpose: SignaturePurpose,
    bucket: string,
    objectKey: string,
    exp: string,
    sig: string,
  ): void {
    const expMs = Number(exp);
    if (!Number.isFinite(expMs) || expMs < Date.now()) {
      throw new AppError("UPLOAD_URL_EXPIRED", 403, "Signed storage URL has expired");
    }
    const expected = this.sign(purpose, bucket, objectKey, expMs);
    const actualBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expected);
    if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
      throw new AppError("FORBIDDEN", 403, "Invalid storage signature");
    }
  }

  async writeObject(
    bucket: string,
    objectKey: string,
    bytes: Buffer,
    mimeType: string,
  ): Promise<void> {
    const target = this.safePath(bucket, objectKey);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes);
    const meta: StoredObjectMetadata = {
      mimeType,
      sizeBytes: bytes.length,
      checksum: "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    };
    await writeFile(this.metaPath(target), JSON.stringify(meta));
  }

  async readObject(
    bucket: string,
    objectKey: string,
  ): Promise<{ bytes: Buffer; mimeType: string } | null> {
    const target = this.safePath(bucket, objectKey);
    try {
      const [bytes, rawMeta] = await Promise.all([
        readFile(target),
        readFile(this.metaPath(target), "utf8"),
      ]);
      const meta = JSON.parse(rawMeta) as StoredObjectMetadata;
      return { bytes, mimeType: meta.mimeType || "application/octet-stream" };
    } catch {
      return null;
    }
  }

  async headObject(
    bucket: string,
    objectKey: string,
  ): Promise<StoredObjectMetadata | null> {
    const target = this.safePath(bucket, objectKey);
    try {
      const rawMeta = await readFile(this.metaPath(target), "utf8");
      return JSON.parse(rawMeta) as StoredObjectMetadata;
    } catch {
      return null;
    }
  }

  async sha256(
    bucket: string,
    objectKey: string,
    mimeType: string,
    sizeBytes: number,
  ): Promise<string | null> {
    const target = this.safePath(bucket, objectKey);
    try {
      const bytes = await readFile(target);
      if (bytes.length !== sizeBytes) return null;
      const signature = SIGNATURES[mimeType];
      if (signature === undefined || !bytes.subarray(0, signature.length).equals(signature)) {
        return null;
      }
      if (mimeType === "image/webp" && bytes.toString("ascii", 8, 12) !== "WEBP") {
        return null;
      }
      return "sha256:" + createHash("sha256").update(bytes).digest("hex");
    } catch {
      return null;
    }
  }

  async publish(
    sourceBucket: string,
    bucket: string,
    objectKey: string,
  ): Promise<void> {
    const existing = await this.readObject(sourceBucket, objectKey);
    if (existing === null) {
      if ((await this.headObject(bucket, objectKey)) !== null) return;
      throw new AppError("FILE_NOT_FOUND", 400, "Uploaded object was not found");
    }
    await this.writeObject(bucket, objectKey, existing.bytes, existing.mimeType);
  }

  async deleteObject(bucket: string, objectKey: string): Promise<void> {
    const target = this.safePath(bucket, objectKey);
    await Promise.all([
      unlink(target).catch(() => undefined),
      unlink(this.metaPath(target)).catch(() => undefined),
    ]);
  }

  private sign(
    purpose: SignaturePurpose,
    bucket: string,
    objectKey: string,
    expMs: number,
  ): string {
    const secret =
      this.config.get<string>("JWT_ACCESS_SECRET") ?? "local-dev-storage-secret";
    return createHmac("sha256", secret)
      .update(`${purpose}:${bucket}:${objectKey}:${expMs}`)
      .digest("hex");
  }

  private buildUrl(
    requestOrigin: string | undefined,
    bucket: string,
    objectKey: string,
    expMs: number,
    sig: string,
  ): string {
    const port = this.config.get<number>("PORT") ?? 3000;
    const origin = (requestOrigin ?? `http://127.0.0.1:${port}`).replace(/\/+$/, "");
    const params = new URLSearchParams({
      bucket,
      key: objectKey,
      exp: String(expMs),
      sig,
    });
    return `${origin}/api/v1/files/local-storage?${params.toString()}`;
  }

  private safePath(bucket: string, objectKey: string): string {
    if (!/^[a-z0-9-]+$/i.test(bucket) || objectKey.includes("..") || objectKey.includes("\\")) {
      throw new AppError("FILE_KEY_INVALID", 400, "Invalid storage key");
    }
    const target = resolve(this.baseDir, bucket, objectKey);
    if (!target.startsWith(this.baseDir + sep)) {
      throw new AppError("FILE_KEY_INVALID", 400, "Invalid storage key");
    }
    return target;
  }

  private metaPath(filePath: string): string {
    return `${filePath}.meta.json`;
  }
}
