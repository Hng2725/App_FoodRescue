import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";

const cartInclude = {
  items: {
    include: { offer: { include: { store: { select: { id: true, name: true } } } } },
    orderBy: { createdAt: "asc" as const },
  },
};

@Injectable()
export class CartRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  getActiveRecord(userId: string) {
    return this.prisma.cart.findFirst({ where: { userId, status: "ACTIVE" }, include: cartInclude });
  }

  findOfferForCart(offerId: string) {
    return this.prisma.offer.findFirst({ where: { id: offerId, deletedAt: null }, include: { store: true } });
  }

  async setItem(userId: string, offerId: string, storeId: string, quantity: number) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
      let cart = await tx.cart.findFirst({ where: { userId, status: "ACTIVE" } });
      cart ??= await tx.cart.create({ data: { userId, storeId } });
      if (cart.storeId === null) cart = await tx.cart.update({ where: { id: cart.id }, data: { storeId } });
      await tx.cartItem.upsert({ where: { cartId_offerId: { cartId: cart.id, offerId } }, create: { cartId: cart.id, offerId, quantity }, update: { quantity } });
      return tx.cart.findUniqueOrThrow({ where: { id: cart.id }, include: cartInclude });
    });
  }

  async removeItem(userId: string, offerId: string) {
    return this.prisma.$transaction(async (tx) => {
      const cart = await tx.cart.findFirst({ where: { userId, status: "ACTIVE" } });
      if (cart === null) return null;
      await tx.cartItem.deleteMany({ where: { cartId: cart.id, offerId } });
      if (await tx.cartItem.count({ where: { cartId: cart.id } }) === 0) await tx.cart.update({ where: { id: cart.id }, data: { storeId: null } });
      return tx.cart.findUniqueOrThrow({ where: { id: cart.id }, include: cartInclude });
    });
  }

  async clear(userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const cart = await tx.cart.findFirst({ where: { userId, status: "ACTIVE" } });
      if (cart === null) return null;
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      return tx.cart.update({ where: { id: cart.id }, data: { storeId: null }, include: cartInclude });
    });
  }
}
