import { describe, expect, it, vi } from "vitest";
import { AdminRepository } from "../../../src/admin/repositories/admin.repository";

describe("Admin repository", () => {
  it("returns the allowed setting values and exposes defaults before seeding", async () => {
    const findMany = vi.fn().mockResolvedValue([
      { key: "private_file.retention_days", value: 35, description: null, updatedAt: new Date(0) },
      { key: "order.cancellation_cutoff_minutes", value: 30 },
      { key: "private.integration.credentials", value: "private" },
    ]);
    const repository = new AdminRepository({ systemSetting: { findMany } } as never, {} as never);
    expect(await repository.settings()).toEqual([
      { key: "private_file.retention_days", value: 35, minimum: 1, maximum: 3650, description: null, updatedAt: new Date(0) },
    ]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      key: { in: ["private_file.retention_days"] },
    } }));
  });

  it("paginates by bigint ID and sanitizes existing audit rows", async () => {
    const findMany = vi.fn().mockResolvedValue([
      { id: 15n, before: { status: "ACTIVE", passwordHash: "secret" }, after: { status: "SUSPENDED" } },
      { id: 14n, before: null, after: null },
    ]);
    const repository = new AdminRepository({ auditLog: { findMany } } as never, {} as never);
    expect(await repository.auditLogs(16n, 1)).toEqual({
      items: [{
        id: "15",
        before: { status: "ACTIVE" },
        after: { status: "SUSPENDED" },
        actorName: null,
        actorEmail: null,
        merchantName: null,
        storeName: null,
      }],
      nextCursor: "15",
    });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { lt: 16n } }, orderBy: { id: "desc" }, take: 2,
    }));
  });

  it("defaults staffLimit to a positive integer when omitted on createPlan (CRIT-02)", async () => {
    const create = vi.fn().mockResolvedValue({ id: "plan-1", code: "PRO", staffLimit: 9999 });
    const record = vi.fn().mockResolvedValue(undefined);
    const tx = { subscriptionPlan: { create } };
    const prisma = { $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
    const repository = new AdminRepository(prisma as never, { record } as never);

    await repository.createPlan("admin-1", {
      code: "PRO",
      name: "Pro Plan",
      priceVnd: 100000,
      durationDays: 30,
      branchLimit: 3,
      offerLimitPerDay: 10,
    });

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ staffLimit: 9999 }),
    });
  });

  it("prevents an admin from suspending their own account (HIGH-11)", async () => {
    const prisma = { $transaction: vi.fn((fn: (t: unknown) => unknown) => fn({})) };
    const repository = new AdminRepository(prisma as never, {} as never);

    await expect(repository.moderateUser("admin-1", "admin-1", true)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      status: 409,
    });
  });

  it("prevents suspending the last active admin (HIGH-11)", async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: "admin-2",
          email: "admin2@foodrescue.local",
          displayName: "Admin 2",
          status: "ACTIVE",
          roles: [{ role: "ADMIN" }],
          createdAt: new Date(0),
          deletedAt: null,
          emailVerifiedAt: new Date(0),
        }),
        count: vi.fn().mockResolvedValue(1),
      },
    };
    const prisma = { $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
    const repository = new AdminRepository(prisma as never, {} as never);

    await expect(repository.moderateUser("admin-1", "admin-2", true)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      status: 409,
    });
  });

  it("prevents reactivating a store that is not suspended (HIGH-11)", async () => {
    const tx = {
      store: {
        findUnique: vi.fn().mockResolvedValue({
          id: "store-1",
          merchantId: "m-1",
          status: "PENDING_APPROVAL",
          deletedAt: null,
        }),
        update: vi.fn(),
      },
    };
    const prisma = { $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
    const repository = new AdminRepository(prisma as never, {} as never);

    await expect(repository.moderateStore("admin-1", "store-1", false)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      status: 409,
    });
    expect(tx.store.update).not.toHaveBeenCalled();
  });
});
