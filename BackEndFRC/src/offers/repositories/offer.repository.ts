import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../database/prisma.service";
import type { CreateOfferDto } from "../dto/create-offer.dto";

const offerInclude = {
  store: { select: { id: true, merchantId: true, name: true, slug: true, city: true, addressLine: true, latitude: true, longitude: true } },
  images: { orderBy: { sortOrder: "asc" as const }, include: { file: { select: { id: true, originalName: true } } } },
  allergens: { include: { allergen: true } },
};

@Injectable()
export class OfferRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  create(storeId: string, preparedById: string | null, input: CreateOfferDto) {
    return this.prisma.offer.create({
      data: {
        storeId,
        preparedById,
        title: input.title.trim(),
        description: input.description?.trim(),
        originalPriceVnd: input.originalPriceVnd,
        rescuePriceVnd: input.rescuePriceVnd,
        initialQuantity: input.initialQuantity,
        availableQuantity: input.initialQuantity,
        pickupStartAt: new Date(input.pickupStartAt),
        pickupEndAt: new Date(input.pickupEndAt),
        images: { create: input.imageFileIds.map((fileId, sortOrder) => ({ fileId, sortOrder })) },
        allergens: { create: input.allergenIds.map((allergenId) => ({ allergenId })) },
      },
      include: offerInclude,
    });
  }

  findManaged(id: string) {
    return this.prisma.offer.findUnique({ where: { id }, include: { store: true, images: true, allergens: true } });
  }

  async update(id: string, input: Partial<CreateOfferDto>) {
    const scalar: Prisma.OfferUpdateInput = {};
    if (input.title !== undefined) scalar.title = input.title.trim();
    if (input.description !== undefined) scalar.description = input.description.trim();
    if (input.originalPriceVnd !== undefined) scalar.originalPriceVnd = input.originalPriceVnd;
    if (input.rescuePriceVnd !== undefined) scalar.rescuePriceVnd = input.rescuePriceVnd;
    if (input.initialQuantity !== undefined) {
      scalar.initialQuantity = input.initialQuantity;
      scalar.availableQuantity = input.initialQuantity;
    }
    if (input.pickupStartAt !== undefined) scalar.pickupStartAt = new Date(input.pickupStartAt);
    if (input.pickupEndAt !== undefined) scalar.pickupEndAt = new Date(input.pickupEndAt);
    return this.prisma.$transaction(async (tx) => {
      if (input.imageFileIds !== undefined) {
        await tx.offerImage.deleteMany({ where: { offerId: id } });
        await tx.offerImage.createMany({ data: input.imageFileIds.map((fileId, sortOrder) => ({ offerId: id, fileId, sortOrder })) });
      }
      if (input.allergenIds !== undefined) {
        await tx.offerAllergen.deleteMany({ where: { offerId: id } });
        await tx.offerAllergen.createMany({ data: input.allergenIds.map((allergenId) => ({ offerId: id, allergenId })) });
      }
      return tx.offer.update({ where: { id }, data: scalar, include: offerInclude });
    });
  }

  publish(id: string, at: Date) {
    return this.prisma.offer.update({ where: { id }, data: { status: "PUBLISHED", publishAt: at }, include: offerInclude });
  }

  cancel(id: string) {
    return this.prisma.offer.update({ where: { id }, data: { status: "CANCELLED" }, include: offerInclude });
  }

  findPublic(id: string, at: Date) {
    return this.prisma.offer.findFirst({ where: { id, status: "PUBLISHED", deletedAt: null, pickupEndAt: { gt: at }, store: { status: "ACTIVE", deletedAt: null } }, include: offerInclude });
  }

  listPublic(at: Date, where: Prisma.OfferWhereInput, take = 100) {
    return this.prisma.offer.findMany({
      where: { ...where, status: "PUBLISHED", deletedAt: null, pickupEndAt: { gt: at }, availableQuantity: { gt: 0 }, store: { status: "ACTIVE", deletedAt: null, ...(where.store as object | undefined) } },
      include: offerInclude,
      orderBy: [{ pickupStartAt: "asc" }, { id: "asc" }],
      take,
    });
  }

  listStores() {
    return this.prisma.store.findMany({ where: { status: "ACTIVE", deletedAt: null }, include: { coverFile: { select: { id: true, originalName: true } } }, orderBy: [{ name: "asc" }, { id: "asc" }] });
  }

  findStore(id: string) {
    return this.prisma.store.findFirst({ where: { id, status: "ACTIVE", deletedAt: null }, include: { coverFile: { select: { id: true, originalName: true } }, merchant: { select: { id: true, displayName: true } } } });
  }

  async ensureAllergensExist(ids: string[]) {
    if (ids.length === 0) return true;
    return (await this.prisma.allergen.count({ where: { id: { in: ids } } })) === new Set(ids).size;
  }

  replaceFavorite(userId: string, target: { offerId?: string; storeId?: string }) {
    return this.prisma.favorite.upsert({
      where: target.offerId !== undefined ? { userId_offerId: { userId, offerId: target.offerId } } : { userId_storeId: { userId, storeId: target.storeId! } },
      create: { userId, ...target },
      update: {},
    });
  }

  removeFavorite(userId: string, favoriteId: string) {
    return this.prisma.favorite.deleteMany({ where: { id: favoriteId, userId } });
  }

  listFavorites(userId: string) {
    return this.prisma.favorite.findMany({ where: { userId }, include: { offer: { include: offerInclude }, store: true }, orderBy: { createdAt: "desc" } });
  }
}
