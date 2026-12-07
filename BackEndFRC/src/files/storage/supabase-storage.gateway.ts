import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../../common/errors/app-error";
import type {
  SignedStorageUrl,
  StorageGateway,
  StoredObjectMetadata,
} from "./storage.gateway";

const signatures: Record<string, Buffer> = {
  "image/jpeg": Buffer.from([0xff, 0xd8, 0xff]),
  "image/png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  "image/webp": Buffer.from("RIFF"),
  "application/pdf": Buffer.from("%PDF-"),
};

@Injectable()
export class SupabaseStorageGateway implements StorageGateway {
  private client: SupabaseClient | undefined;

  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  async createSignedUpload(
    bucket: string,
    objectKey: string,
  ): Promise<SignedStorageUrl> {
    const { data, error } = await this.storage()
      .storage.from(bucket)
      .createSignedUploadUrl(objectKey, { upsert: false });
    if (error !== null) throw this.storageError();
    return {
      url: data.signedUrl,
      token: data.token,
      expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
    };
  }

  async headObject(
    bucket: string,
    objectKey: string,
  ): Promise<StoredObjectMetadata | null> {
    const separator = objectKey.lastIndexOf("/");
    const folder = separator < 0 ? "" : objectKey.slice(0, separator);
    const name = separator < 0 ? objectKey : objectKey.slice(separator + 1);
    const { data, error } = await this.storage().storage.from(bucket).list(folder, {
      limit: 1,
      search: name,
    });
    if (error !== null) throw this.storageError();
    const object = data.find((candidate) => candidate.name === name);
    if (object === undefined) return null;
    const metadata = object.metadata as
      | { mimetype?: string; size?: number; eTag?: string; etag?: string }
      | null;
    return {
      mimeType: metadata?.mimetype ?? "application/octet-stream",
      sizeBytes: Number(metadata?.size ?? 0),
      checksum: metadata?.eTag ?? metadata?.etag ?? null,
    };
  }

  async createSignedDownload(
    bucket: string,
    objectKey: string,
    expiresInSeconds: number,
  ): Promise<SignedStorageUrl> {
    const { data, error } = await this.storage()
      .storage.from(bucket)
      .createSignedUrl(objectKey, expiresInSeconds);
    if (error !== null) throw this.storageError();
    return {
      url: data.signedUrl,
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
    };
  }

  async sha256(bucket: string, objectKey: string, mimeType: string, sizeBytes: number): Promise<string | null> {
    const { data, error } = await this.storage().storage.from(bucket).download(objectKey);
    if (error !== null) throw this.storageError();
    if (data.size !== sizeBytes) return null;
    const bytes = Buffer.from(await data.arrayBuffer());
    const signature = signatures[mimeType];
    if (signature === undefined || !bytes.subarray(0, signature.length).equals(signature)) return null;
    if (mimeType === "image/webp" && bytes.toString("ascii", 8, 12) !== "WEBP") return null;
    return "sha256:" + createHash("sha256").update(bytes).digest("hex");
  }

  async publish(sourceBucket: string, bucket: string, objectKey: string): Promise<void> {
    const { error } = await this.storage().storage.from(sourceBucket)
      .copy(objectKey, objectKey, { destinationBucket: bucket });
    if (error !== null && await this.headObject(bucket, objectKey) === null) throw this.storageError();
  }

  async deleteObject(bucket: string, objectKey: string): Promise<void> {
    const { error } = await this.storage().storage.from(bucket).remove([objectKey]);
    if (error !== null) throw this.storageError();
  }

  private storage(): SupabaseClient {
    if (this.client !== undefined) return this.client;
    const url = this.config.get<string>("SUPABASE_URL");
    const key = this.config.get<string>("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) {
      throw new AppError(
        "STORAGE_NOT_CONFIGURED",
        503,
        "File storage is not configured",
      );
    }
    this.client = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    return this.client;
  }

  private storageError(): AppError {
    return new AppError(
      "STORAGE_UNAVAILABLE",
      503,
      "File storage is temporarily unavailable",
    );
  }
}
