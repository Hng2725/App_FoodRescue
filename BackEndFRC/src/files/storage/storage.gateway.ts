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
  createSignedUpload(bucket: string, objectKey: string): Promise<SignedStorageUrl>;
  headObject(bucket: string, objectKey: string): Promise<StoredObjectMetadata | null>;
  createSignedDownload(
    bucket: string,
    objectKey: string,
    expiresInSeconds: number,
  ): Promise<SignedStorageUrl>;
  deleteObject(bucket: string, objectKey: string): Promise<void>;
}
