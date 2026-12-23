export interface StoredObjectMetadata {
  mimeType: string;
  sizeBytes: number;
  checksum: string | null;
}

export interface SignedStorageUrl {
  url: string;
  expiresAt: Date;
  token?: string;
}

export const STORAGE_GATEWAY = "STORAGE_GATEWAY";

export interface StorageGateway {
  readonly providerName?: string;
  createSignedUpload(
    bucket: string,
    objectKey: string,
    requestOrigin?: string,
  ): Promise<SignedStorageUrl>;
  headObject(bucket: string, objectKey: string): Promise<StoredObjectMetadata | null>;
  sha256?(bucket: string, objectKey: string, mimeType: string, sizeBytes: number): Promise<string | null>;
  publish?(sourceBucket: string, bucket: string, objectKey: string): Promise<void>;
  createSignedDownload(
    bucket: string,
    objectKey: string,
    expiresInSeconds: number,
    requestOrigin?: string,
  ): Promise<SignedStorageUrl>;
  deleteObject(bucket: string, objectKey: string): Promise<void>;
}
