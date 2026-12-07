import { describe, expect, it, vi } from "vitest";
import {
  InvalidInventoryQuantityError,
  OfferInventoryRepository,
  OfferUnavailableError,
} from "../../src/database/repositories/offer-inventory.repository";

function createPrismaMock(updateCount: number) {
  return {
    offer: {
      updateMany: vi.fn().mockResolvedValue({ count: updateCount }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        id: "offer-1",
        availableQuantity: 3,
        reservedQuantity: 2,
      }),
    },
  };
}

describe("OfferInventoryRepository", () => {
  it("reserves stock with one guarded atomic update", async () => {
    const prisma = createPrismaMock(1);
    const repository = new OfferInventoryRepository(prisma as never);

    await expect(repository.reserve("offer-1", 2)).resolves.toMatchObject({
      availableQuantity: 3,
      reservedQuantity: 2,
    });

    expect(prisma.offer.updateMany).toHaveBeenCalledWith({
      where: {
        id: "offer-1",
        status: "PUBLISHED",
        availableQuantity: { gte: 2 },
        pickupEndAt: { gt: expect.any(Date) },
      },
      data: {
        availableQuantity: { decrement: 2 },
        reservedQuantity: { increment: 2 },
      },
    });
  });

  it("rejects an invalid quantity before touching the database", async () => {
    const prisma = createPrismaMock(1);
    const repository = new OfferInventoryRepository(prisma as never);

    await expect(repository.reserve("offer-1", 0)).rejects.toBeInstanceOf(
      InvalidInventoryQuantityError,
    );
    expect(prisma.offer.updateMany).not.toHaveBeenCalled();
  });

  it("reports an unavailable offer when the guarded update changes no row", async () => {
    const repository = new OfferInventoryRepository(createPrismaMock(0) as never);

    await expect(repository.reserve("offer-1", 2)).rejects.toBeInstanceOf(
      OfferUnavailableError,
    );
  });

  it("releases only stock that is currently reserved", async () => {
    const prisma = createPrismaMock(1);
    const repository = new OfferInventoryRepository(prisma as never);

    await repository.release("offer-1", 2);

    expect(prisma.offer.updateMany).toHaveBeenCalledWith({
      where: {
        id: "offer-1",
        reservedQuantity: { gte: 2 },
      },
      data: {
        availableQuantity: { increment: 2 },
        reservedQuantity: { decrement: 2 },
      },
    });
  });
});
