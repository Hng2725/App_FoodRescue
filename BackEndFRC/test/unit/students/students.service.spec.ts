import { describe, expect, it, vi } from "vitest";
import { StudentsService } from "../../../src/students/students.service";

const studentId = "11111111-1111-4111-8111-111111111111";

describe("StudentsService", () => {
  it("accepts only an owned private student document", async () => {
    const repository = {
      hasPendingVerification: vi.fn().mockResolvedValue(false),
      submitVerification: vi.fn().mockResolvedValue({ id: "verification-1" }),
    };
    const files = {
      findById: vi.fn().mockResolvedValue({
        id: "file-1",
        category: "STUDENT_DOCUMENT",
        visibility: "PRIVATE",
        objectKey: `users/${studentId}/student-document/card.pdf`,
      }),
    };
    const service = new StudentsService(repository as never, files as never);

    await expect(
      service.submitVerification(studentId, { documentFileId: "file-1" }),
    ).resolves.toMatchObject({ id: "verification-1" });
  });

  it("rejects another student's document and a second pending submission", async () => {
    const repository = {
      hasPendingVerification: vi.fn().mockResolvedValue(false),
      submitVerification: vi.fn(),
    };
    const files = {
      findById: vi.fn().mockResolvedValue({
        id: "file-1",
        category: "STUDENT_DOCUMENT",
        visibility: "PRIVATE",
        objectKey: "users/another-user/student-document/card.pdf",
      }),
    };
    const service = new StudentsService(repository as never, files as never);
    await expect(
      service.submitVerification(studentId, { documentFileId: "file-1" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });

    files.findById.mockResolvedValue({
      id: "file-1",
      category: "STUDENT_DOCUMENT",
      visibility: "PRIVATE",
      objectKey: `users/${studentId}/student-document/card.pdf`,
    });
    repository.hasPendingVerification.mockResolvedValue(true);
    await expect(
      service.submitVerification(studentId, { documentFileId: "file-1" }),
    ).rejects.toMatchObject({ code: "VERIFICATION_ALREADY_PENDING", status: 409 });
  });

  it("returns impact from completed order snapshots", async () => {
    const repository = {
      getImpact: vi.fn().mockResolvedValue({
        completedOrders: 2,
        rescuedItems: 5,
        savedVnd: 125_000,
      }),
    };
    const service = new StudentsService(repository as never, {} as never);

    await expect(service.getImpact(studentId)).resolves.toEqual({
      completedOrders: 2,
      rescuedItems: 5,
      savedVnd: 125_000,
    });
  });
});
