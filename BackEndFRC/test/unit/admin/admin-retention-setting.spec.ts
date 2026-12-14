import { describe, expect, it, vi } from "vitest";
import { RetentionJobsService } from "../../../src/jobs/retention-jobs.service";

describe("Private file retention setting", () => {
  it.each([[2, "2026-12-12"], ["2", "2025-12-14"], [0, "2025-12-14"], [undefined, "2025-12-14"]])(
    "honors a valid stored value (%s) and otherwise keeps the default",
    async (value, expectedDate) => {
      const findUnique = vi.fn().mockResolvedValue(value === undefined ? null : { value });
      const mockDelete = () => vi.fn().mockResolvedValue({ count: 0 });
      const storedFile = { deleteMany: mockDelete() };
      const refreshSession = { deleteMany: mockDelete() };
      const service = new RetentionJobsService({
        systemSetting: { findUnique }, storedFile, refreshSession,
        passwordResetToken: { deleteMany: mockDelete() }, emailVerificationToken: { deleteMany: mockDelete() },
      } as never);

      await service.purge(new Date("2026-12-14T00:00:00.000Z"));

      expect(findUnique).toHaveBeenCalledWith({ where: { key: "private_file.retention_days" } });
      expect(storedFile.deleteMany).toHaveBeenCalledWith({ where: {
        visibility: "PRIVATE", createdAt: { lt: new Date(expectedDate) },
        studentVerificationDocuments: { none: {} }, subscriptionPaymentProofs: { none: {} },
      }, limit: 100 });
      expect(refreshSession.deleteMany).toHaveBeenCalledWith({ where: {
        OR: [
          { expiresAt: { lt: new Date("2026-12-07") } },
          { revokedAt: { lt: new Date("2026-12-07") } },
        ],
      }, limit: 100 });
    },
  );
});
