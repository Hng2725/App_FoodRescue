import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";

@Injectable()
export class SocketRoomService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async forUser(userId: string) {
    const memberships = await this.prisma.merchantMembership.findMany({
      where: { userId, status: "ACTIVE", merchant: { deletedAt: null } },
      select: {
        merchantId: true,
        role: true,
        storeAccess: { select: { storeId: true } },
        merchant: { select: { stores: { where: { deletedAt: null }, select: { id: true } } } },
      },
    });
    const rooms = new Set<string>([`user:${userId}`]);
    for (const membership of memberships) {
      rooms.add(`merchant:${membership.merchantId}`);
      const assigned = new Set(membership.storeAccess.map(({ storeId }) => storeId));
      for (const { id } of membership.merchant.stores) {
        if (membership.role === "OWNER" || assigned.has(id)) rooms.add(`store:${id}`);
      }
    }
    return [...rooms];
  }
}
