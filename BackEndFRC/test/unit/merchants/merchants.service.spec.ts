import { describe, expect, it, vi } from "vitest";
import { MerchantsService } from "../../../src/merchants/merchants.service";
import { MerchantRepository } from "../../../src/merchants/repositories/merchant.repository";
import { StaffService } from "../../../src/merchants/staff.service";

describe("MerchantsService", () => {
  it("creates the merchant and its Owner membership through one repository command", async () => {
    const repository = {
      createMerchantWithOwner: vi.fn().mockResolvedValue({
        id: "merchant-1",
        displayName: "Campus Canteen",
        verification: "PENDING",
      }),
    };
    const service = new MerchantsService(repository as never, {} as never, {} as never);

    await expect(
      service.createMerchant("owner-1", {
        legalName: "Campus Canteen Company",
        displayName: "Campus Canteen",
        contactEmail: "CANTEEN@CAMPUS.EDU.VN",
      }),
    ).resolves.toMatchObject({ id: "merchant-1", verification: "PENDING" });
    expect(repository.createMerchantWithOwner).toHaveBeenCalledWith("owner-1", {
      legalName: "Campus Canteen Company",
      displayName: "Campus Canteen",
      contactEmail: "canteen@campus.edu.vn",
    });
  });

  it("rejects duplicate days and hours whose opening is not before closing", async () => {
    const service = new MerchantsService({} as never, {} as never, {} as never);
    await expect(
      service.createStore("owner-1", "merchant-1", {
        code: "MAIN",
        name: "Main Branch",
        slug: "main-branch",
        addressLine: "1 Campus Road",
        city: "Ho Chi Minh City",
        businessHours: [
          { dayOfWeek: 1, opensAt: "18:00", closesAt: "08:00", isClosed: false },
          { dayOfWeek: 1, opensAt: "08:00", closesAt: "18:00", isClosed: false },
        ],
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", status: 400 });
  });

  it("lists caller merchants and filters stores by assigned branches for non-owners", async () => {
    const repository = {
      listUserMerchants: vi.fn().mockResolvedValue([{ id: "merchant-1", displayName: "Canteen" }]),
      listAssignedStoreIds: vi.fn().mockResolvedValue(["store-a"]),
      listStores: vi.fn().mockResolvedValue([{ id: "store-a" }]),
    };
    const policy = {
      requireMerchantAccess: vi
        .fn()
        .mockResolvedValueOnce({ kind: "MEMBERSHIP", merchantId: "merchant-1", membershipId: "mem-staff", role: "STAFF" })
        .mockResolvedValueOnce({ kind: "MEMBERSHIP", merchantId: "merchant-1", membershipId: "mem-owner", role: "OWNER" }),
    };
    const service = new MerchantsService(repository as never, policy as never, {} as never);

    await expect(service.listMyMerchants("user-1")).resolves.toEqual({
      items: [{ id: "merchant-1", displayName: "Canteen" }],
    });

    await service.listStores("staff-1", "merchant-1");
    expect(repository.listAssignedStoreIds).toHaveBeenCalledWith("mem-staff");
    expect(repository.listStores).toHaveBeenCalledWith("merchant-1", ["store-a"]);

    await service.listStores("owner-1", "merchant-1");
    expect(repository.listStores).toHaveBeenLastCalledWith("merchant-1", undefined);
  });
});

describe("StaffService", () => {
  it("normalizes pending invitations and sends the raw token only through email", async () => {
    const repository = {
      createInvitation: vi.fn().mockResolvedValue({ id: "invitation-1" }),
      getMerchant: vi.fn().mockResolvedValue({ displayName: "Campus Canteen" }),
      getUser: vi.fn().mockResolvedValue({ displayName: "Owner" }),
    };
    const policy = { requireMerchantAccess: vi.fn().mockResolvedValue({ role: "OWNER" }) };
    const tokens = {
      generateRefreshToken: vi.fn().mockReturnValue("raw-invitation-token"),
      hashOpaqueToken: vi.fn().mockReturnValue("hashed-invitation-token"),
    };
    const email = { sendStaffInvitation: vi.fn().mockResolvedValue(undefined) };
    const service = new StaffService(
      repository as never,
      policy as never,
      tokens as never,
      email as never,
      { assertCanAddStaff: vi.fn().mockResolvedValue(undefined) } as never,
    );

    await service.invite("owner-1", "merchant-1", {
      email: "  STAFF@Campus.edu.vn ",
      role: "STAFF",
    });

    expect(repository.createInvitation).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "staff@campus.edu.vn",
        tokenHash: "hashed-invitation-token",
      }),
    );
    expect(email.sendStaffInvitation).toHaveBeenCalledWith(
      expect.objectContaining({ token: "raw-invitation-token" }),
    );
  });

  it("delegates ownership transfer to one transactional repository command", async () => {
    const repository = { transferOwnership: vi.fn().mockResolvedValue(undefined) };
    const policy = { requireMerchantAccess: vi.fn().mockResolvedValue({ role: "OWNER" }) };
    const service = new StaffService(
      repository as never,
      policy as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await service.transferOwnership("owner-1", "merchant-1", "member-2");
    expect(repository.transferOwnership).toHaveBeenCalledWith(
      "merchant-1",
      "owner-1",
      "member-2",
    );
  });
});

describe("MerchantRepository safeguards", () => {
  it("blocks submitStoreVerification when store is SUSPENDED or ACTIVE (CRIT-05)", async () => {
    for (const status of ["ACTIVE", "SUSPENDED", "PENDING_APPROVAL"]) {
      const tx = {
        store: { findUnique: vi.fn().mockResolvedValue({ id: "s-1", status, deletedAt: null }), update: vi.fn() },
        storeVerification: { create: vi.fn() },
      };
      const prisma = { $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
      const repo = new MerchantRepository(prisma as never);
      await expect(repo.submitStoreVerification("s-1")).rejects.toMatchObject({
        code: "VALIDATION_ERROR",
        status: 409,
      });
      expect(tx.storeVerification.create).not.toHaveBeenCalled();
    }
  });

  it("omits tokenHash from createInvitation select and clears storeAccess on removeMember/re-accept (HIGH-10)", async () => {
    const create = vi.fn().mockResolvedValue({ id: "inv-1", email: "a@b.com", role: "STAFF", status: "PENDING" });
    const prismaInvite = {
      staffInvitation: { findFirst: vi.fn().mockResolvedValue(null), create },
    };
    const inviteRepo = new MerchantRepository(prismaInvite as never);
    await inviteRepo.createInvitation({
      merchantId: "m-1",
      email: "a@b.com",
      role: "STAFF",
      tokenHash: "secret-hash",
      invitedByUserId: "u-1",
      expiresAt: new Date(Date.now() + 60_000),
    });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.not.objectContaining({ tokenHash: true }),
      }),
    );

    const deleteMany = vi.fn().mockResolvedValue({ count: 2 });
    const txRemove = {
      merchantMembership: {
        findUnique: vi.fn().mockResolvedValue({ id: "mem-1", merchantId: "m-1", role: "STAFF", status: "ACTIVE" }),
        update: vi.fn().mockResolvedValue({ id: "mem-1", status: "REMOVED" }),
      },
      membershipStore: { deleteMany },
    };
    const removeRepo = new MerchantRepository({
      $transaction: vi.fn((fn: (t: typeof txRemove) => unknown) => fn(txRemove)),
    } as never);
    await removeRepo.removeMember("m-1", "mem-1", new Date());
    expect(deleteMany).toHaveBeenCalledWith({ where: { membershipId: "mem-1" } });
  });
});
