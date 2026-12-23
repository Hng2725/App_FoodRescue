import { randomUUID } from "node:crypto";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppError } from "../common/errors/app-error";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import type { FileCategory, FileVisibility } from "../generated/prisma/enums";
import { FileRepository } from "./repositories/file.repository";
import {
  STORAGE_GATEWAY,
  type StorageGateway,
} from "./storage/storage.gateway";

export interface UploadFileInput {
  category: FileCategory;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
}

export interface CompleteUploadInput extends UploadFileInput {
  objectKey: string;
}

interface FilePolicy {
  maxBytes: number;
  mimeTypes: string[];
  visibility: FileVisibility;
}

const IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"];
const DOCUMENT_MIMES = [...IMAGE_MIMES, "application/pdf"];
const POLICIES: Record<FileCategory, FilePolicy> = {
  AVATAR: { maxBytes: 2 * 1024 * 1024, mimeTypes: IMAGE_MIMES, visibility: "PUBLIC" },
  STUDENT_DOCUMENT: { maxBytes: 10 * 1024 * 1024, mimeTypes: DOCUMENT_MIMES, visibility: "PRIVATE" },
  MERCHANT_LOGO: { maxBytes: 5 * 1024 * 1024, mimeTypes: IMAGE_MIMES, visibility: "PUBLIC" },
  STORE_COVER: { maxBytes: 5 * 1024 * 1024, mimeTypes: IMAGE_MIMES, visibility: "PUBLIC" },
  OFFER_IMAGE: { maxBytes: 5 * 1024 * 1024, mimeTypes: IMAGE_MIMES, visibility: "PUBLIC" },
  PAYMENT_PROOF: { maxBytes: 10 * 1024 * 1024, mimeTypes: DOCUMENT_MIMES, visibility: "PRIVATE" },
  OTHER: { maxBytes: 10 * 1024 * 1024, mimeTypes: DOCUMENT_MIMES, visibility: "PRIVATE" },
};

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

@Injectable()
export class FilesService {
  private readonly publicBucket: string;
  private readonly privateBucket: string;

  constructor(
    @Inject(STORAGE_GATEWAY) private readonly storage: StorageGateway,
    @Inject(FileRepository) private readonly files: FileRepository,
    @Inject(ConfigService) config?: ConfigService,
  ) {
    this.publicBucket = config?.get<string>("SUPABASE_PUBLIC_BUCKET") ?? "public-assets";
    this.privateBucket = config?.get<string>("SUPABASE_PRIVATE_BUCKET") ?? "private-documents";
  }

  async createUploadIntent(
    principal: AuthenticatedPrincipal,
    input: UploadFileInput,
    requestOrigin?: string,
  ) {
    const policy = this.assertPolicy(input);
    const bucket = this.uploadBucketFor(policy.visibility, input.checksum);
    const extension = EXTENSIONS[input.mimeType] ?? "bin";
    const categoryPath = input.category.toLowerCase().replaceAll("_", "-");
    const objectKey = `users/${principal.userId}/${categoryPath}/${randomUUID()}.${extension}`;
    const signed = requestOrigin === undefined
      ? await this.storage.createSignedUpload(bucket, objectKey)
      : await this.storage.createSignedUpload(bucket, objectKey, requestOrigin);
    return { ...signed, bucket, objectKey };
  }

  async completeUpload(
    principal: AuthenticatedPrincipal,
    input: CompleteUploadInput,
  ) {
    const policy = this.assertPolicy(input);
    this.assertOwnedObjectKey(principal.userId, input.category, input.objectKey);
    const existing = await this.files.findByObjectKey(input.objectKey);
    if (existing !== null) return existing;

    const bucket = this.bucketFor(policy.visibility);
    const uploadBucket = this.uploadBucketFor(policy.visibility, input.checksum);
    const object = await this.storage.headObject(uploadBucket, input.objectKey);
    if (object === null) {
      const completed = await this.files.findByObjectKey(input.objectKey);
      if (completed !== null) return completed;
      throw new AppError("FILE_NOT_FOUND", HttpStatus.BAD_REQUEST, "Uploaded object was not found");
    }
    const metadataMatches = object.mimeType === input.mimeType && object.sizeBytes === input.sizeBytes;
    const digest = metadataMatches
      ? await this.storage.sha256?.(uploadBucket, input.objectKey, input.mimeType, input.sizeBytes)
      : undefined;
    const checksum = input.checksum.startsWith("sha256:") && digest !== undefined ? digest : object.checksum;
    if (!metadataMatches || digest === null || checksum !== input.checksum) {
      throw new AppError(
        "FILE_METADATA_MISMATCH",
        HttpStatus.BAD_REQUEST,
        "Uploaded object metadata does not match the intent",
      );
    }
    if (uploadBucket !== bucket) await this.storage.publish?.(uploadBucket, bucket, input.objectKey);
    const stored = await this.files.create({
      storageProvider: this.storage.providerName ?? "supabase",
      bucket,
      objectKey: input.objectKey,
      originalName: input.originalName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      checksum: input.checksum,
      visibility: policy.visibility,
      category: input.category,
    });
    if (uploadBucket !== bucket) {
      await this.storage.deleteObject(uploadBucket, input.objectKey).catch(() => undefined);
    }
    return stored;
  }

  async createDownloadUrl(
    principal: AuthenticatedPrincipal | null,
    fileId: string,
    requestOrigin?: string,
  ) {
    const file = await this.files.findById(fileId);
    if (file === null) throw this.notFound();
    if (file.visibility === "PRIVATE") {
      const ownerId = file.objectKey.split("/")[1];
      if (
        principal === null ||
        (principal.userId !== ownerId && !principal.roles.includes("ADMIN"))
      ) {
        throw this.notFound();
      }
    }
    const ttl = file.visibility === "PRIVATE" ? 300 : 3_600;
    return requestOrigin === undefined
      ? this.storage.createSignedDownload(file.bucket, file.objectKey, ttl)
      : this.storage.createSignedDownload(file.bucket, file.objectKey, ttl, requestOrigin);
  }

  private assertPolicy(input: UploadFileInput): FilePolicy {
    const policy = POLICIES[input.category];
    if (!policy.mimeTypes.includes(input.mimeType)) {
      throw new AppError(
        "FILE_TYPE_NOT_ALLOWED",
        HttpStatus.BAD_REQUEST,
        "File type is not allowed for this category",
      );
    }
    if (input.sizeBytes > policy.maxBytes) {
      throw new AppError("FILE_TOO_LARGE", HttpStatus.BAD_REQUEST, "File exceeds the category size limit");
    }
    return policy;
  }

  private assertOwnedObjectKey(
    userId: string,
    category: FileCategory,
    objectKey: string,
  ): void {
    const categoryPath = category.toLowerCase().replaceAll("_", "-");
    const prefix = `users/${userId}/${categoryPath}/`;
    if (
      !objectKey.startsWith(prefix) ||
      objectKey.includes("..") ||
      objectKey.includes("\\") ||
      objectKey.slice(prefix.length).includes("/")
    ) {
      throw new AppError("FILE_KEY_INVALID", HttpStatus.BAD_REQUEST, "Object key is invalid");
    }
  }

  private bucketFor(visibility: FileVisibility): string {
    return visibility === "PUBLIC" ? this.publicBucket : this.privateBucket;
  }

  private uploadBucketFor(visibility: FileVisibility, checksum: string): string {
    return this.storage.publish && checksum.startsWith("sha256:") ? this.privateBucket : this.bucketFor(visibility);
  }

  private notFound(): AppError {
    return new AppError("NOT_FOUND", HttpStatus.NOT_FOUND, "Resource not found");
  }
}
