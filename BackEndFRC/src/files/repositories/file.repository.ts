import { Inject, Injectable } from "@nestjs/common";
import type { FileCategory, FileVisibility } from "../../generated/prisma/enums";
import { PrismaService } from "../../database/prisma.service";

export interface FileRecord {
  id: string;
  storageProvider: string;
  bucket: string;
  objectKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string | null;
  visibility: FileVisibility;
  category: FileCategory;
  createdAt: Date;
}

@Injectable()
export class FileRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async create(input: Omit<FileRecord, "id" | "createdAt" | "sizeBytes"> & {
    sizeBytes: number;
  }): Promise<FileRecord> {
    try {
      return this.map(await this.prisma.storedFile.create({
        data: { ...input, sizeBytes: BigInt(input.sizeBytes) },
      }));
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        const existing = await this.findByObjectKey(input.objectKey);
        if (existing !== null) return existing;
      }
      throw error;
    }
  }

  async findById(id: string): Promise<FileRecord | null> {
    const file = await this.prisma.storedFile.findUnique({ where: { id } });
    return file === null ? null : this.map(file);
  }

  async findByObjectKey(objectKey: string): Promise<FileRecord | null> {
    const file = await this.prisma.storedFile.findUnique({ where: { objectKey } });
    return file === null ? null : this.map(file);
  }

  private map(file: {
    id: string;
    storageProvider: string;
    bucket: string;
    objectKey: string;
    originalName: string;
    mimeType: string;
    sizeBytes: bigint;
    checksum: string | null;
    visibility: FileVisibility;
    category: FileCategory;
    createdAt: Date;
  }): FileRecord {
    return { ...file, sizeBytes: Number(file.sizeBytes) };
  }
}
