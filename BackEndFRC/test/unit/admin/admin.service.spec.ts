import { describe, expect, it, vi } from "vitest";
import { AdminService } from "../../../src/admin/admin.service";

describe("AdminService", () => {
  it("requires a rejection reason", async () => {
    const service = new AdminService({} as never);
    await expect(service.reviewStudentVerification("admin", "verification", { decision: "REJECTED" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
  it("validates typed system settings", async () => {
    const repository = { updateSetting: vi.fn() };
    const service = new AdminService(repository as never);
    await expect(service.updateSetting("admin", "order.cancellation_cutoff_minutes", { value: -1 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
