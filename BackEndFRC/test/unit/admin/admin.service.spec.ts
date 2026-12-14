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
    for (const value of [-1, 1441, 10.5, "30", null]) {
      await expect(service.updateSetting("admin", "order.cancellation_cutoff_minutes", { value })).rejects.toMatchObject({ status: 400 });
    }
    await expect(service.updateSetting("admin", "private_file.retention_days", { value: 0 })).rejects.toMatchObject({ status: 400 });
    await expect(service.updateSetting("admin", "constructor", { value: 1 })).rejects.toMatchObject({ status: 400 });
    expect(repository.updateSetting).not.toHaveBeenCalled();
    await service.updateSetting("admin", "order.cancellation_cutoff_minutes", { value: 0 });
    expect(repository.updateSetting).toHaveBeenCalledWith("admin", "order.cancellation_cutoff_minutes", 0, undefined);
  });
});
