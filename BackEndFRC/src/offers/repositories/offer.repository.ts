import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../database/prisma.service";
import type { CreateOfferDto } from "../dto/create-offer.dto";

const offerInclude = {
  store: { select: { id: true, merchantId: true, name: true, slug: true, city: true, addressLine: true, latitude: true, longitude: true } },
  images: { orderBy: { sortOrder: "asc" as const }, include: { file: { select: { id: true, originalName: true } } } },
  allergens: { include: { allergen: true } },
};

const publicStore = { status: "ACTIVE", deletedAt: null } satisfies Prisma.StoreWhereInput;
const storeSelect = {
  id: true, name: true, description: true, city: true, district: true, ward: true,
  addressLine: true, latitude: true, longitude: true, coverFileId: true, phone: true,
} satisfies Prisma.StoreSelect;

function publicOffer(at: Date): Prisma.OfferWhereInput {
  return { status: "PUBLISHED", deletedAt: null, pickupEndAt: { gt: at }, store: publicStore };
}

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

  async listManaged(storeId: string, take: number, cursor?: string) {
    if (cursor !== undefined) {
      const pivot = await this.prisma.offer.findFirst({ where: { id: cursor, storeId, deletedAt: null }, select: { id: true } });
      if (pivot === null) return [];
    }
    return this.prisma.offer.findMany({
      where: { storeId, deletedAt: null },
      include: offerInclude,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take,
      ...(cursor === undefined ? {} : { cursor: { id: cursor }, skip: 1 }),
    });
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
    return this.prisma.offer.findFirst({ where: { id, ...publicOffer(at) }, include: offerInclude });
  }

  async listPublic(at: Date, where: Prisma.OfferWhereInput, take?: number, cursor?: string) {
    const pivot = cursor === undefined ? null : await this.prisma.offer.findUnique({
      where: { id: cursor }, select: { id: true, pickupStartAt: true },
    });
    if (cursor !== undefined && pivot === null) return [];
    const after: Prisma.OfferWhereInput = pivot ? { OR: [
      { pickupStartAt: { gt: pivot.pickupStartAt } },
      { pickupStartAt: pivot.pickupStartAt, id: { gt: pivot.id } },
    ] } : {};
    return this.prisma.offer.findMany({
      where: { AND: [where, publicOffer(at), after], availableQuantity: { gt: 0 } },
      include: offerInclude,
      orderBy: [{ pickupStartAt: "asc" }, { id: "asc" }],
      take,
    });
  }

  async listStores(take: number, cursor?: string) {
    const pivot = cursor === undefined ? null : await this.prisma.store.findFirst({
      where: { id: cursor, ...publicStore },
      select: { id: true, name: true },
    });
    if (cursor !== undefined && pivot === null) return [];
    const after: Prisma.StoreWhereInput = pivot ? { OR: [
      { name: { gt: pivot.name } },
      { name: pivot.name, id: { gt: pivot.id } },
    ] } : {};
    return this.prisma.store.findMany({
      where: { AND: [publicStore, after] },
      select: storeSelect,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take,
    });
  }

  findStore(id: string) {
    return this.prisma.store.findFirst({ where: { id, ...publicStore }, select: storeSelect });
  }

  listAllergens() {
    return this.prisma.allergen.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true } });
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
    return this.prisma.favorite.findMany({
      where: { userId, OR: [{ offer: publicOffer(new Date()) }, { store: publicStore }] },
      select: { id: true, offerId: true, storeId: true, offer: { include: offerInclude }, store: { select: storeSelect } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  }
}
