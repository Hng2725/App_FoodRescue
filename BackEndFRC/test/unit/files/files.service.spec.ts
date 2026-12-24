import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { describe, expect, it, vi } from "vitest";
import { CreateUploadIntentDto } from "../../../src/files/dto/create-upload-intent.dto";
import { FilesService } from "../../../src/files/files.service";

const student = {
  userId: "11111111-1111-4111-8111-111111111111",
  sessionId: "session-1",
  roles: ["STUDENT" as const],
};

function createService(staged = false) {
  const storage = {
    createSignedUpload: vi.fn().mockResolvedValue({
      url: "https://storage.test/upload",
      token: "upload-token",
      expiresAt: new Date(Date.now() + 120_000),
    }),
    headObject: vi.fn(),
    createSignedDownload: vi.fn().mockResolvedValue({
      url: "https://storage.test/download?expires=300",
      expiresAt: new Date(Date.now() + 300_000),
    }),
    deleteObject: vi.fn().mockResolvedValue(undefined),
    publish: staged ? vi.fn().mockResolvedValue(undefined) : undefined,
    sha256: staged ? vi.fn() : undefined,
  };
  const repository = {
    create: vi.fn(async (input) => ({ id: "file-1", ...input })),
    findById: vi.fn(),
    findByObjectKey: vi.fn().mockResolvedValue(null),
  };
  return {
    storage,
    repository,
    service: new FilesService(storage as never, repository as never),
  };
}

describe("FilesService", () => {
  it("stages web uploads privately and publishes only after content verification", async () => {
    const { service, storage } = createService(true);
    const input = {
      category: "AVATAR" as const, originalName: "avatar.png", mimeType: "image/png",
      sizeBytes: 40, checksum: "sha256:" + "a".repeat(64),
    };
    const intent = await service.createUploadIntent(student, input);
    expect(intent.bucket).toBe("private-documents");
    expect(storage.createSignedUpload).toHaveBeenCalledWith("private-documents", intent.objectKey);
    storage.headObject.mockResolvedValue({ mimeType: input.mimeType, sizeBytes: input.sizeBytes, checksum: "legacy-etag" });
    storage.sha256?.mockResolvedValueOnce(null).mockResolvedValueOnce(input.checksum);
    const completion = { ...input, objectKey: intent.objectKey };
    await expect(service.completeUpload(student, completion)).rejects.toMatchObject({ code: "FILE_METADATA_MISMATCH" });
    expect(storage.publish).not.toHaveBeenCalled();
    await expect(service.completeUpload(student, completion)).resolves.toMatchObject({
      bucket: "public-assets", visibility: "PUBLIC",
    });
    expect(storage.publish).toHaveBeenCalledWith("private-documents", "public-assets", intent.objectKey);
  });

  it("rejects non-sha256 checksums in CreateUploadIntentDto and still isolates staged uploads (HIGH-02)", async () => {
    const invalidDto = plainToInstance(CreateUploadIntentDto, {
      category: "OFFER_IMAGE",
      originalName: "meal.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 1024,
      checksum: "not-a-sha256-checksum",
    });
    const errors = await validate(invalidDto);
    expect(errors.some((e) => e.property === "checksum")).toBe(true);

    const { service, storage } = createService(true);
    const intent = await service.createUploadIntent(student, {
      category: "OFFER_IMAGE",
      originalName: "meal.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 1024,
      checksum: "legacy-checksum",
    });
    expect(intent.bucket).toBe("private-documents");
    expect(storage.createSignedUpload).toHaveBeenCalledWith("private-documents", intent.objectKey);
  });

  it("rejects a MIME type that is not allowed for the category", async () => {
    const { service, storage } = createService();

    await expect(
      service.createUploadIntent(student, {
        category: "AVATAR",
        originalName: "avatar.pdf",
        mimeType: "application/pdf",
        sizeBytes: 100,
        checksum: "sha256-avatar",
      }),
    ).rejects.toMatchObject({ code: "FILE_TYPE_NOT_ALLOWED", status: 400 });
    expect(storage.createSignedUpload).not.toHaveBeenCalled();
  });

  it.each([
    ["AVATAR", 2 * 1024 * 1024 + 1],
    ["OFFER_IMAGE", 5 * 1024 * 1024 + 1],
    ["STUDENT_DOCUMENT", 10 * 1024 * 1024 + 1],
    ["PAYMENT_PROOF", 10 * 1024 * 1024 + 1],
  ] as const)("rejects an oversized %s", async (category, sizeBytes) => {
    const { service } = createService();
    const mimeType = category === "AVATAR" || category === "OFFER_IMAGE"
      ? "image/jpeg"
      : "application/pdf";

    await expect(
      service.createUploadIntent(student, {
        category,
        originalName: "upload.bin",
        mimeType,
        sizeBytes,
        checksum: "sha256-file",
      }),
    ).rejects.toMatchObject({ code: "FILE_TOO_LARGE", status: 400 });
  });

  it("builds the object key from trusted principal/category data", async () => {
    const { service, storage } = createService();

    const intent = await service.createUploadIntent(student, {
      category: "OFFER_IMAGE",
      originalName: "../../dangerous name.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 1_024,
      checksum: "sha256-image",
    });

    expect(intent.objectKey).toMatch(
      /^users\/11111111-1111-4111-8111-111111111111\/offer-image\/[0-9a-f-]+\.jpg$/,
    );
    expect(intent.objectKey).not.toContain("..");
    expect(storage.createSignedUpload).toHaveBeenCalledWith(
      "public-assets",
      intent.objectKey,
    );
  });

  it("rejects completion when the object is missing", async () => {
    const { service, storage } = createService();
    storage.headObject.mockResolvedValue(null);

    await expect(
      service.completeUpload(student, {
        category: "AVATAR",
        objectKey: `users/${student.userId}/avatar/file.jpg`,
        originalName: "avatar.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 1_024,
        checksum: "sha256-avatar",
      }),
    ).rejects.toMatchObject({ code: "FILE_NOT_FOUND", status: 400 });
  });

  it("rejects size or checksum mismatches reported by storage", async () => {
    const { service, storage } = createService();
    storage.headObject.mockResolvedValue({
      mimeType: "image/jpeg",
      sizeBytes: 2_048,
      checksum: "different-checksum",
    });

    await expect(
      service.completeUpload(student, {
        category: "AVATAR",
        objectKey: `users/${student.userId}/avatar/file.jpg`,
        originalName: "avatar.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 1_024,
        checksum: "sha256-avatar",
      }),
    ).rejects.toMatchObject({ code: "FILE_METADATA_MISMATCH", status: 400 });
  });

  it("denies another user a private download", async () => {
    const { service, repository } = createService();
    repository.findById.mockResolvedValue({
      id: "private-file",
      bucket: "private-documents",
      objectKey: `users/${student.userId}/student-document/file.pdf`,
      visibility: "PRIVATE",
      category: "STUDENT_DOCUMENT",
    });

    await expect(
      service.createDownloadUrl(
        { ...student, userId: "22222222-2222-4222-8222-222222222222" },
        "private-file",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });

  it("allows public offer images and signs private downloads for five minutes", async () => {
    const { service, repository, storage } = createService();
    repository.findById.mockResolvedValueOnce({
      id: "offer-image",
      bucket: "public-assets",
      objectKey: "users/other/offer-image/image.jpg",
      visibility: "PUBLIC",
      category: "OFFER_IMAGE",
    });
    await expect(
      service.createDownloadUrl(null, "offer-image"),
    ).resolves.toMatchObject({ url: expect.any(String) });

    repository.findById.mockResolvedValueOnce({
      id: "student-document",
      bucket: "private-documents",
      objectKey: `users/${student.userId}/student-document/file.pdf`,
      visibility: "PRIVATE",
      category: "STUDENT_DOCUMENT",
    });
    await service.createDownloadUrl(student, "student-document");
    expect(storage.createSignedDownload).toHaveBeenLastCalledWith(
      "private-documents",
      expect.any(String),
      300,
    );
  });
});
