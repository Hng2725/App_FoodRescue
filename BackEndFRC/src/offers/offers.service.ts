import { Inject, Injectable } from "@nestjs/common";
import { AccessPolicyService } from "../access/access-policy.service";
import { AppError } from "../common/errors/app-error";
import type { CursorPageDto } from "../common/dto/cursor-page.dto";
import { FileRepository } from "../files/repositories/file.repository";
import { EntitlementService } from "../subscriptions/entitlement.service";
import type { CreateOfferDto } from "./dto/create-offer.dto";
import type { FavoriteTargetDto } from "./dto/search-offers.dto";
import type { UpdateOfferDto } from "./dto/update-offer.dto";
import { OfferRepository } from "./repositories/offer.repository";

@Injectable()
export class OffersService {
  constructor(
    @Inject(OfferRepository) private readonly offers: OfferRepository,
    @Inject(AccessPolicyService) private readonly policy: AccessPolicyService,
    @Inject(EntitlementService) private readonly entitlements: EntitlementService,
    @Inject(FileRepository) private readonly files: FileRepository,
  ) {}

  async listManaged(userId: string, merchantId: string, storeId: string, page: CursorPageDto) {
    const access = await this.policy.requireStoreAccess(userId, storeId, "STAFF");
    if (access.merchantId !== merchantId) throw new AppError("NOT_FOUND", 404, "Resource not found");
    const limit = page.limit ?? 20;
    const rows = await this.offers.listManaged(storeId, limit + 1, page.cursor);
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
  }

  async create(userId: string, merchantId: string, storeId: string, input: CreateOfferDto) {
    const access = await this.policy.requireStoreAccess(userId, storeId, "STAFF");
    if (access.merchantId !== merchantId) throw new AppError("NOT_FOUND", 404, "Resource not found");
    await this.validateInput(userId, input);
    return this.offers.create(storeId, access.kind === "MEMBERSHIP" ? access.membershipId : null, input);
  }

  async update(userId: string, merchantId: string, storeId: string, offerId: string, input: UpdateOfferDto) {
    const offer = await this.requireManaged(userId, merchantId, storeId, offerId);
    if (offer.status !== "DRAFT" && offer.status !== "SCHEDULED") throw new AppError("VALIDATION_ERROR", 409, "Only draft offers can be edited");
    const existingImageIds = new Set(offer.images.map((img) => img.fileId));
    await this.validateInput(userId, {
      ...offer,
      ...input,
      imageFileIds: input.imageFileIds ?? offer.images.map((img) => img.fileId),
      allergenIds: input.allergenIds ?? offer.allergens.map((a) => a.allergenId),
    } as unknown as CreateOfferDto, existingImageIds);
    return this.offers.update(offerId, input);
  }

  async publish(userId: string, merchantId: string, storeId: string, offerId: string) {
    const offer = await this.requireManaged(userId, merchantId, storeId, offerId);
    if (offer.status !== "DRAFT" && offer.status !== "SCHEDULED") throw new AppError("VALIDATION_ERROR", 409, "Offer cannot be published");
    if (offer.store.status !== "ACTIVE") {
      throw new AppError("STORE_NOT_ACTIVE", 409, "Store must be approved and active before publishing offers");
    }
    const now = new Date();
    if (offer.pickupEndAt <= now || offer.pickupEndAt <= offer.pickupStartAt) {
      throw new AppError("VALIDATION_ERROR", 400, "Pickup window is invalid or has ended");
    }
    if (offer.availableQuantity <= 0) {
      throw new AppError("VALIDATION_ERROR", 400, "Offer must have available quantity");
    }
    if (offer.rescuePriceVnd >= offer.originalPriceVnd) {
      throw new AppError("VALIDATION_ERROR", 400, "Rescue price must be lower than original price");
    }
    for (const img of offer.images) {
      const file = await this.files.findById(img.fileId);
      if (file === null || file.category !== "OFFER_IMAGE" || file.visibility !== "PUBLIC") {
        throw new AppError("NOT_FOUND", 404, "Resource not found");
      }
    }
    await this.entitlements.assertCanPublishOffer(merchantId, now);
    return this.offers.publish(offerId, now);
  }

  async cancel(userId: string, merchantId: string, storeId: string, offerId: string) {
    const offer = await this.requireManaged(userId, merchantId, storeId, offerId);
    if (["CANCELLED", "ENDED", "SOLD_OUT"].includes(offer.status)) throw new AppError("VALIDATION_ERROR", 409, "Offer cannot be cancelled");
    return this.offers.cancel(offerId);
  }

  async addFavorite(userId: string, input: FavoriteTargetDto) {
    if ((input.offerId === undefined) === (input.storeId === undefined)) throw new AppError("VALIDATION_ERROR", 400, "Choose exactly one favorite target");
    if (input.offerId !== undefined && await this.offers.findPublic(input.offerId, new Date()) === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
    if (input.storeId !== undefined && await this.offers.findStore(input.storeId) === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
    return this.offers.replaceFavorite(userId, input);
  }

  listFavorites(userId: string) { return this.offers.listFavorites(userId); }
  removeFavorite(userId: string, favoriteId: string) { return this.offers.removeFavorite(userId, favoriteId); }

  private async requireManaged(userId: string, merchantId: string, storeId: string, offerId: string) {
    const access = await this.policy.requireStoreAccess(userId, storeId, "STAFF");
    if (access.merchantId !== merchantId) throw new AppError("NOT_FOUND", 404, "Resource not found");
    const offer = await this.offers.findManaged(offerId);
    if (offer === null || offer.storeId !== storeId || offer.store.merchantId !== merchantId || offer.deletedAt !== null) throw new AppError("NOT_FOUND", 404, "Resource not found");
    return offer;
  }

  private async validateInput(userId: string, input: CreateOfferDto, existingImageIds?: ReadonlySet<string>) {
    const start = new Date(input.pickupStartAt);
    const end = new Date(input.pickupEndAt);
    if (input.rescuePriceVnd >= input.originalPriceVnd) throw new AppError("VALIDATION_ERROR", 400, "Rescue price must be lower than original price");
    if (end <= start) throw new AppError("VALIDATION_ERROR", 400, "Pickup end must be after pickup start");
    if (!await this.offers.ensureAllergensExist(input.allergenIds)) throw new AppError("VALIDATION_ERROR", 400, "Unknown allergen");
    for (const fileId of input.imageFileIds) {
      const file = await this.files.findById(fileId);
      const isExistingImage = existingImageIds?.has(fileId) ?? false;
      const ownerMatches = isExistingImage || (file?.objectKey.startsWith(`users/${userId}/offer-image/`) ?? false);
      if (file === null || file.category !== "OFFER_IMAGE" || file.visibility !== "PUBLIC" || !ownerMatches) throw new AppError("NOT_FOUND", 404, "Resource not found");
    }
  }
}
