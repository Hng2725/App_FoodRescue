import { describe, expect, it, vi } from "vitest";
import { AccessPolicyService } from "../../../src/access/access-policy.service";

function prismaWith(input: {
  roles?: string[];
  membership?: { id: string; role: "OWNER" | "MANAGER" | "STAFF"; status: string } | null;
  anyMembership?: boolean;
  store?: { id: string; merchantId: string } | null;
  assigned?: boolean;
}) {
  return {
    user: {
      findUnique: vi.fn().mockResolvedValue({
        roles: (input.roles ?? []).map((role) => ({ role })),
      }),
    },
    merchantMembership: {
      findUnique: vi.fn().mockResolvedValue(input.membership ?? null),
      findFirst: vi
        .fn()
        .mockResolvedValue(input.anyMembership ? { id: "some-membership" } : null),
    },
    store: {
      findUnique: vi.fn().mockResolvedValue(input.store ?? null),
    },
    membershipStore: {
      findUnique: vi
        .fn()
        .mockResolvedValue(input.assigned ? { membershipId: "membership-1" } : null),
    },
  };
}

describe("AccessPolicyService", () => {
  it("allows an Admin to access any merchant without a membership", async () => {
    const prisma = prismaWith({ roles: ["ADMIN"] });
    const service = new AccessPolicyService(prisma as never);

    await expect(
      service.requireMerchantAccess("admin-1", "merchant-1"),
    ).resolves.toMatchObject({ kind: "ADMIN" });
    expect(prisma.merchantMembership.findUnique).not.toHaveBeenCalled();
  });

  it("denies a Student who has no merchant membership", async () => {
    const service = new AccessPolicyService(
      prismaWith({ roles: ["STUDENT"] }) as never,
    );

    await expect(
      service.requireMerchantAccess("student-1", "merchant-1"),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });

  it("denies an inactive merchant membership", async () => {
    const service = new AccessPolicyService(
      prismaWith({
        roles: ["MERCHANT"],
        membership: { id: "membership-1", role: "OWNER", status: "SUSPENDED" },
        anyMembership: true,
      }) as never,
    );

    await expect(
      service.requireMerchantAccess("owner-1", "merchant-1"),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });

  it("allows an Owner to access every store in their merchant", async () => {
    const service = new AccessPolicyService(
      prismaWith({
        roles: ["MERCHANT"],
        membership: { id: "membership-1", role: "OWNER", status: "ACTIVE" },
        store: { id: "store-1", merchantId: "merchant-1" },
      }) as never,
    );

    await expect(
      service.requireStoreAccess("owner-1", "store-1"),
    ).resolves.toMatchObject({ role: "OWNER", storeId: "store-1" });
  });

  it("allows assigned Staff and hides an unassigned store with 404", async () => {
    const assigned = new AccessPolicyService(
      prismaWith({
        roles: ["MERCHANT"],
        membership: { id: "membership-1", role: "STAFF", status: "ACTIVE" },
        store: { id: "store-1", merchantId: "merchant-1" },
        assigned: true,
      }) as never,
    );
    await expect(
      assigned.requireStoreAccess("staff-1", "store-1"),
    ).resolves.toMatchObject({ role: "STAFF" });

    const unassigned = new AccessPolicyService(
      prismaWith({
        roles: ["MERCHANT"],
        membership: { id: "membership-1", role: "STAFF", status: "ACTIVE" },
        store: { id: "store-2", merchantId: "merchant-1" },
        assigned: false,
      }) as never,
    );
    await expect(
      unassigned.requireStoreAccess("staff-1", "store-2"),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });

  it("enforces the requested minimum membership role", async () => {
    const service = new AccessPolicyService(
      prismaWith({
        roles: ["MERCHANT"],
        membership: { id: "membership-1", role: "STAFF", status: "ACTIVE" },
      }) as never,
    );

    await expect(
      service.requireMerchantAccess("staff-1", "merchant-1", "MANAGER"),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });
});
