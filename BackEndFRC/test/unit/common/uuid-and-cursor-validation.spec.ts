import { ROUTE_ARGS_METADATA } from "@nestjs/common/constants";
import { ParseUUIDPipe } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { describe, expect, it, vi } from "vitest";
import { AdminController } from "../../../src/admin/admin.controller";
import { AdminRepository } from "../../../src/admin/repositories/admin.repository";
import { TransferOwnershipDto } from "../../../src/merchants/dto/staff-actions.dto";
import { MerchantsController } from "../../../src/merchants/merchants.controller";
import { StaffController } from "../../../src/merchants/staff.controller";
import { StoresController } from "../../../src/merchants/stores.controller";
import { MerchantOffersPageDto } from "../../../src/offers/dto/search-offers.dto";
import { MerchantOffersController } from "../../../src/offers/merchant-offers.controller";
import { OfferRepository } from "../../../src/offers/repositories/offer.repository";
import { SubscriptionsController } from "../../../src/subscriptions/subscriptions.controller";

interface RouteArgMeta {
  data?: string;
  pipes?: unknown[];
}

function paramPipes(controller: object, methodName: string, paramName: string): unknown[] {
  const metadata = (Reflect.getMetadata(ROUTE_ARGS_METADATA, controller.constructor, methodName) ?? {}) as Record<
    string,
    RouteArgMeta
  >;
  const entry = Object.values(metadata).find((item) => item.data === paramName);
  return entry?.pipes ?? [];
}

function hasUuidPipe(controller: object, methodName: string, paramName: string): boolean {
  return paramPipes(controller, methodName, paramName).some(
    (pipe) => pipe === ParseUUIDPipe || pipe instanceof ParseUUIDPipe,
  );
}

describe("HIGH-07 & HIGH-08: UUID validation and missing cursor safety", () => {
  it("attaches ParseUUIDPipe to all UUID path params across Merchant, Store, Staff, Subscription, Offer, and Admin controllers", () => {
    const cases: Array<[object, string, string]> = [
      [MerchantsController.prototype, "submitVerification", "merchantId"],
      [MerchantsController.prototype, "listStores", "merchantId"],
      [MerchantsController.prototype, "createStore", "merchantId"],
      [StoresController.prototype, "update", "storeId"],
      [StoresController.prototype, "submitVerification", "storeId"],
      [StaffController.prototype, "list", "merchantId"],
      [StaffController.prototype, "invite", "merchantId"],
      [StaffController.prototype, "changeRole", "merchantId"],
      [StaffController.prototype, "changeRole", "membershipId"],
      [StaffController.prototype, "assignStores", "merchantId"],
      [StaffController.prototype, "assignStores", "membershipId"],
      [StaffController.prototype, "remove", "merchantId"],
      [StaffController.prototype, "remove", "membershipId"],
      [StaffController.prototype, "transfer", "merchantId"],
      [SubscriptionsController.prototype, "getSubscription", "merchantId"],
      [SubscriptionsController.prototype, "listMerchantPayments", "merchantId"],
      [SubscriptionsController.prototype, "submitPayment", "merchantId"],
      [MerchantOffersController.prototype, "list", "merchantId"],
      [MerchantOffersController.prototype, "list", "storeId"],
      [MerchantOffersController.prototype, "create", "merchantId"],
      [MerchantOffersController.prototype, "create", "storeId"],
      [MerchantOffersController.prototype, "update", "merchantId"],
      [MerchantOffersController.prototype, "update", "storeId"],
      [MerchantOffersController.prototype, "update", "offerId"],
      [MerchantOffersController.prototype, "publish", "merchantId"],
      [MerchantOffersController.prototype, "publish", "storeId"],
      [MerchantOffersController.prototype, "publish", "offerId"],
      [MerchantOffersController.prototype, "cancel", "merchantId"],
      [MerchantOffersController.prototype, "cancel", "storeId"],
      [MerchantOffersController.prototype, "cancel", "offerId"],
      [AdminController.prototype, "reviewStudent", "id"],
    ];

    for (const [proto, method, param] of cases) {
      expect(hasUuidPipe(proto, method, param), `${proto.constructor.name}.${method}(:${param})`).toBe(true);
    }
  });

  it("validates UUIDs on TransferOwnershipDto and MerchantOffersPageDto", async () => {
    const validUuid = "11111111-1111-4111-8111-111111111111";

    expect(await validate(plainToInstance(TransferOwnershipDto, { targetMembershipId: "not-a-uuid" }))).toHaveLength(1);
    expect(await validate(plainToInstance(TransferOwnershipDto, { targetMembershipId: validUuid }))).toHaveLength(0);

    expect(await validate(plainToInstance(MerchantOffersPageDto, { cursor: "not-a-uuid" }))).toHaveLength(1);
    expect(await validate(plainToInstance(MerchantOffersPageDto, { cursor: validUuid }))).toHaveLength(0);
    expect(await validate(plainToInstance(MerchantOffersPageDto, {}))).toHaveLength(0);
  });

  it("returns empty array from OfferRepository.listStores when cursor does not exist", async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const findMany = vi.fn();
    const repository = new OfferRepository({ store: { findFirst, findMany } } as never);

    const rows = await repository.listStores(21, "11111111-1111-4111-8111-111111111111");

    expect(rows).toEqual([]);
    expect(findFirst).toHaveBeenCalledTimes(1);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("uses keyset pagination in OfferRepository.listStores when cursor pivot exists", async () => {
    const findFirst = vi.fn().mockResolvedValue({ id: "11111111-1111-4111-8111-111111111111", name: "Alpha Store" });
    const findMany = vi.fn().mockResolvedValue([{ id: "22222222-2222-4222-8222-222222222222", name: "Beta Store" }]);
    const repository = new OfferRepository({ store: { findFirst, findMany } } as never);

    const rows = await repository.listStores(21, "11111111-1111-4111-8111-111111111111");

    expect(rows).toHaveLength(1);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { status: "ACTIVE", deletedAt: null },
            {
              OR: [
                { name: { gt: "Alpha Store" } },
                { name: "Alpha Store", id: { gt: "11111111-1111-4111-8111-111111111111" } },
              ],
            },
          ],
        },
        take: 21,
      }),
    );
  });

  it("returns empty page from AdminRepository.users when cursor does not exist", async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const findMany = vi.fn();
    const repository = new AdminRepository({ user: { findUnique, findMany } } as never, {} as never);

    const page = await repository.users("11111111-1111-4111-8111-111111111111", 20);

    expect(page).toEqual({ items: [], nextCursor: null });
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("uses keyset pagination in AdminRepository.users when cursor pivot exists", async () => {
    const createdAt = new Date("2026-12-20T10:00:00.000Z");
    const findUnique = vi.fn().mockResolvedValue({ id: "11111111-1111-4111-8111-111111111111", createdAt });
    const findMany = vi.fn().mockResolvedValue([
      { id: "22222222-2222-4222-8222-222222222222", email: "b@example.com", displayName: "B", status: "ACTIVE", roles: ["BUYER"], createdAt: new Date("2026-12-19T10:00:00.000Z") },
    ]);
    const repository = new AdminRepository({ user: { findUnique, findMany } } as never, {} as never);

    const page = await repository.users("11111111-1111-4111-8111-111111111111", 20);

    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBeNull();
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { createdAt: { lt: createdAt } },
            { createdAt, id: { lt: "11111111-1111-4111-8111-111111111111" } },
          ],
        },
        take: 21,
      }),
    );
  });
});
