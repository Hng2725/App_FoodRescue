import { Inject, Injectable } from "@nestjs/common";
import {
  InvalidInventoryQuantityError,
  InventoryReleaseError,
  OfferUnavailableError,
} from "../../common/errors/database.errors";
import { PrismaService } from "../prisma.service";

export {
  InvalidInventoryQuantityError,
  InventoryReleaseError,
  OfferUnavailableError,
} from "../../common/errors/database.errors";

type OfferClient = Pick<PrismaService, "offer">;

@Injectable()
export class OfferInventoryRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: OfferClient,
  ) {}

  async reserve(offerId: string, quantity: number) {
    this.assertQuantity(quantity);

    const result = await this.prisma.offer.updateMany({
      where: {
        id: offerId,
        status: "PUBLISHED",
        availableQuantity: { gte: quantity },
        pickupEndAt: { gt: new Date() },
      },
      data: {
        availableQuantity: { decrement: quantity },
        reservedQuantity: { increment: quantity },
      },
    });

    if (result.count !== 1) {
      throw new OfferUnavailableError(offerId);
    }

    return this.prisma.offer.findUniqueOrThrow({ where: { id: offerId } });
  }

  async release(offerId: string, quantity: number) {
    this.assertQuantity(quantity);

    const result = await this.prisma.offer.updateMany({
      where: {
        id: offerId,
        reservedQuantity: { gte: quantity },
      },
      data: {
        availableQuantity: { increment: quantity },
        reservedQuantity: { decrement: quantity },
      },
    });

    if (result.count !== 1) {
      throw new InventoryReleaseError(offerId);
    }

    return this.prisma.offer.findUniqueOrThrow({ where: { id: offerId } });
  }

  private assertQuantity(quantity: number): void {
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      throw new InvalidInventoryQuantityError(quantity);
    }
  }
}
