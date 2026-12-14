import { describe, expect, it, vi } from "vitest";
import { AdminRepository } from "../../../src/admin/repositories/admin.repository";

describe("Admin repository", () => {
  it("returns the allowed setting values and exposes defaults before seeding", async () => {
    const findMany = vi.fn().mockResolvedValue([
      { key: "private_file.retention_days", value: 35, description: null, updatedAt: new Date(0) },
      { key: "private.integration.credentials", value: "private" },
    ]);
    const repository = new AdminRepository({ systemSetting: { findMany } } as never, {} as never);
    expect(await repository.settings()).toEqual([
      { key: "order.cancellation_cutoff_minutes", value: 30, minimum: 0, maximum: 1440, description: null, updatedAt: null },
      { key: "private_file.retention_days", value: 35, minimum: 1, maximum: 3650, description: null, updatedAt: new Date(0) },
    ]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      key: { in: ["order.cancellation_cutoff_minutes", "private_file.retention_days"] },
    } }));
  });

  it("paginates by bigint ID and sanitizes existing audit rows", async () => {
    const findMany = vi.fn().mockResolvedValue([
      { id: 15n, before: { status: "ACTIVE", passwordHash: "secret" }, after: { status: "SUSPENDED" } },
      { id: 14n, before: null, after: null },
    ]);
    const repository = new AdminRepository({ auditLog: { findMany } } as never, {} as never);
    expect(await repository.auditLogs(16n, 1)).toEqual({
      items: [{ id: "15", before: { status: "ACTIVE" }, after: { status: "SUSPENDED" } }],
      nextCursor: "15",
    });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { lt: 16n } }, orderBy: { id: "desc" }, take: 2,
    }));
  });
});
