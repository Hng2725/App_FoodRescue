import { describe, expect, it, vi } from "vitest";
import { AppError } from "../../../src/common/errors/app-error";
import { OffersService } from "../../../src/offers/offers.service";

describe("OffersService", () => {
  const makeService = () => {
    const repository = {
      create: vi.fn(),
      findManaged: vi.fn(),
      listManaged: vi.fn(),
      ensureAllergensExist: vi.fn().mockResolvedValue(true),
      update: vi.fn(),
      publish: vi.fn(),
      cancel: vi.fn(),
      replaceFavorite: vi.fn(),
      removeFavorite: vi.fn(),
      listFavorites: vi.fn(),
    };
    const policy = {
      requireStoreAccess: vi.fn().mockResolvedValue({
        kind: "MEMBERSHIP",
        merchantId: "merchant",
        membershipId: "member",
        role: "OWNER",
      }),
    };
    const entitlements = { assertCanPublishOffer: vi.fn() };
    const files = { findById: vi.fn() };
    return {
      service: new OffersService(
        repository as never,
        policy as never,
        entitlements as never,
        files as never,
      ),
      repository,
      policy,
      entitlements,
      files,
    };
  };

  it("rejects a rescue price that is not lower than the original price", async () => {
    const { service } = makeService();
    await expect(
      service.create("user", "merchant", "store", {
        title: "Meal",
        originalPriceVnd: 20000,
        rescuePriceVnd: 20000,
        initialQuantity: 2,
        pickupStartAt: new Date(Date.now() + 60_000).toISOString(),
        pickupEndAt: new Date(Date.now() + 120_000).toISOString(),
        imageFileIds: [],
        allergenIds: [],
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("rejects invalid pickup window and unauthorized image file", async () => {
    const { service, files } = makeService();
    await expect(
      service.create("user", "merchant", "store", {
        title: "Meal",
        originalPriceVnd: 30000,
        rescuePriceVnd: 15000,
        initialQuantity: 2,
        pickupStartAt: new Date(Date.now() + 120_000).toISOString(),
        pickupEndAt: new Date(Date.now() + 60_000).toISOString(),
        imageFileIds: [],
        allergenIds: [],
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    files.findById.mockResolvedValue({
      id: "file-1",
      category: "OFFER_IMAGE",
      visibility: "PUBLIC",
      objectKey: "users/other-user/offer-image/a.png",
    });
    await expect(
      service.create("user", "merchant", "store", {
        title: "Meal",
        originalPriceVnd: 30000,
        rescuePriceVnd: 15000,
        initialQuantity: 2,
        pickupStartAt: new Date(Date.now() + 60_000).toISOString(),
        pickupEndAt: new Date(Date.now() + 120_000).toISOString(),
        imageFileIds: ["file-1"],
        allergenIds: [],
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });

  it("blocks unapproved store, zero quantity, expired plan, and staff outside branch on publish", async () => {
    const { service, repository, policy, entitlements } = makeService();

    // Unapproved store
    repository.findManaged.mockResolvedValueOnce({
      id: "offer",
      storeId: "store",
      status: "DRAFT",
      deletedAt: null,
      availableQuantity: 2,
      originalPriceVnd: 30000,
      rescuePriceVnd: 15000,
      pickupStartAt: new Date(Date.now() + 10_000),
      pickupEndAt: new Date(Date.now() + 60_000),
      images: [],
      store: { merchantId: "merchant", status: "PENDING_APPROVAL" },
    });
    await expect(service.publish("user", "merchant", "store", "offer")).rejects.toMatchObject({
      code: "STORE_NOT_ACTIVE",
      status: 409,
    });

    // Zero available quantity
    repository.findManaged.mockResolvedValueOnce({
      id: "offer",
      storeId: "store",
      status: "DRAFT",
      deletedAt: null,
      availableQuantity: 0,
      originalPriceVnd: 30000,
      rescuePriceVnd: 15000,
      pickupStartAt: new Date(Date.now() + 10_000),
      pickupEndAt: new Date(Date.now() + 60_000),
      images: [],
      store: { merchantId: "merchant", status: "ACTIVE" },
    });
    await expect(service.publish("user", "merchant", "store", "offer")).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      status: 400,
    });

    // Expired plan
    repository.findManaged.mockResolvedValueOnce({
      id: "offer",
      storeId: "store",
      status: "DRAFT",
      deletedAt: null,
      availableQuantity: 2,
      originalPriceVnd: 30000,
      rescuePriceVnd: 15000,
      pickupStartAt: new Date(Date.now() + 10_000),
      pickupEndAt: new Date(Date.now() + 60_000),
      images: [],
      store: { merchantId: "merchant", status: "ACTIVE" },
    });
    entitlements.assertCanPublishOffer.mockRejectedValueOnce(
      new AppError("PLAN_LIMIT_REACHED", 409, "Plan expired"),
    );
    await expect(service.publish("user", "merchant", "store", "offer")).rejects.toMatchObject({
      code: "PLAN_LIMIT_REACHED",
      status: 409,
    });

    // Staff outside branch
    policy.requireStoreAccess.mockRejectedValueOnce(
      new AppError("NOT_FOUND", 404, "Resource not found"),
    );
    await expect(service.publish("staff", "merchant", "store", "offer")).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });
  });

  it("checks tenant, active store, and subscription before publishing", async () => {
    const { service, repository, policy, entitlements } = makeService();
    policy.requireStoreAccess.mockResolvedValue({
      kind: "MEMBERSHIP",
      merchantId: "merchant",
      membershipId: "member",
      role: "OWNER",
    });
    repository.findManaged.mockResolvedValue({
      id: "offer",
      storeId: "store",
      status: "DRAFT",
      deletedAt: null,
      availableQuantity: 3,
      originalPriceVnd: 40000,
      rescuePriceVnd: 20000,
      pickupStartAt: new Date(Date.now() + 10_000),
      pickupEndAt: new Date(Date.now() + 60_000),
      images: [],
      store: { merchantId: "merchant", status: "ACTIVE" },
    });
    repository.publish.mockResolvedValue({ id: "offer", status: "PUBLISHED" });
    await service.publish("user", "merchant", "store", "offer");
    expect(entitlements.assertCanPublishOffer).toHaveBeenCalledWith("merchant", expect.any(Date));
    expect(repository.publish).toHaveBeenCalledWith("offer", expect.any(Date));
  });

  it("lists managed offers with cursor pagination", async () => {
    const { service, repository } = makeService();
    repository.listManaged.mockResolvedValue([{ id: "o1" }, { id: "o2" }, { id: "o3" }]);
    const page = await service.listManaged("user", "merchant", "store", { limit: 2 });
    expect(page).toEqual({ items: [{ id: "o1" }, { id: "o2" }], nextCursor: "o2" });
  });

  it("requires exactly one favorite target", async () => {
    const { service } = makeService();
    await expect(service.addFavorite("student", {})).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(
      service.addFavorite("student", { offerId: "offer", storeId: "store" }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
