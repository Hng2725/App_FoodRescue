import { describe, expect, it, vi } from "vitest";
import { ReportsService } from "../../../src/engagement/reports.service";

describe("ReportsService", () => {
  it("rejects self-reporting with 400 VALIDATION_ERROR", async () => {
    const repository = { targetExists: vi.fn(), createReport: vi.fn() };
    const service = new ReportsService(repository as never);

    await expect(service.create("user-1", {
      reportedUserId: "user-1",
      category: "OTHER",
      description: "Reporting self",
    })).rejects.toMatchObject({ code: "VALIDATION_ERROR", status: 400 });
    expect(repository.targetExists).not.toHaveBeenCalled();
    expect(repository.createReport).not.toHaveBeenCalled();
  });
});
