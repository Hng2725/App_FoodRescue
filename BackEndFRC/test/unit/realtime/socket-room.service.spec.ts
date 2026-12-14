import { describe, expect, it, vi } from "vitest";
import { SocketRoomService } from "../../../src/realtime/socket-room.service";

describe("SocketRoomService", () => {
  it("derives rooms from database membership and never accepts client room names", async () => {
    const prisma = { merchantMembership: { findMany: vi.fn().mockResolvedValue([
      { merchantId: "merchant", role: "OWNER", storeAccess: [], merchant: { stores: [{ id: "owner-store" }] } },
      {
        merchantId: "merchant-2", role: "STAFF", storeAccess: [{ storeId: "store" }, { storeId: "deleted-store" }, { storeId: "other-merchant-store" }],
        merchant: { stores: [{ id: "store" }, { id: "unassigned-store" }] },
      },
    ]) } };
    const service = new SocketRoomService(prisma as never);
    expect(await service.forUser("user")).toEqual(["user:user", "merchant:merchant", "store:owner-store", "merchant:merchant-2", "store:store"]);
    expect(prisma.merchantMembership.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: "user", status: "ACTIVE", merchant: { deletedAt: null } },
    }));
  });
});
