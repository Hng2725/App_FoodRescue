import { describe, expect, it, vi } from "vitest";
import { OffersService } from "../../../src/offers/offers.service";

describe("OffersService", () => {
  const makeService = () => {
    const repository = {
      create: vi.fn(),
      findManaged: vi.fn(),
      update: vi.fn(),
      publish: vi.fn(),
      cancel: vi.fn(),
      replaceFavorite: vi.fn(),
      removeFavorite: vi.fn(),
      listFavorites: vi.fn(),
    };
    const policy = { requireStoreAccess: vi.fn().mockResolvedValue({ kind: "MEMBERSHIP", merchantId: "merchant", membershipId: "member", role: "OWNER" }) };
    const entitlements = { assertCanPublishOffer: vi.fn() };
    const files = { findById: vi.fn() };
    return {
      service: new OffersService(repository as never, policy as never, entitlements as never, files as never),
      repository,
      policy,
      entitlements,
      files,
    };
  };

  it("rejects a rescue price that is not lower than the original price", async () => {
    const { service } = makeService();
    await expect(service.create("user", "merchant", "store", {
      title: "Meal",
      originalPriceVnd: 20000,
      rescuePriceVnd: 20000,
      initialQuantity: 2,
      pickupStartAt: new Date(Date.now() + 60_000).toISOString(),
      pickupEndAt: new Date(Date.now() + 120_000).toISOString(),
      imageFileIds: [],
      allergenIds: [],
    })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("checks tenant and subscription before publishing", async () => {
    const { service, repository, policy, entitlements } = makeService();
    policy.requireStoreAccess.mockResolvedValue({ kind: "MEMBERSHIP", merchantId: "merchant", membershipId: "member", role: "OWNER" });
    repository.findManaged.mockResolvedValue({ id: "offer", storeId: "store", status: "DRAFT", deletedAt: null, pickupEndAt: new Date(Date.now() + 60_000), store: { merchantId: "merchant" } });
    repository.publish.mockResolvedValue({ id: "offer", status: "PUBLISHED" });
    await service.publish("user", "merchant", "store", "offer");
    expect(entitlements.assertCanPublishOffer).toHaveBeenCalledWith("merchant", expect.any(Date));
    expect(repository.publish).toHaveBeenCalledWith("offer", expect.any(Date));
  });

  it("requires exactly one favorite target", async () => {
    const { service } = makeService();
    await expect(service.addFavorite("student", {})).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(service.addFavorite("student", { offerId: "offer", storeId: "store" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
