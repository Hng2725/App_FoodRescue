import { describe, expect, it, vi } from "vitest";
import { SocketRoomService } from "../../../src/realtime/socket-room.service";

describe("SocketRoomService", () => {
  it("derives rooms from database membership and never accepts client room names", async () => {
    const prisma = { merchantMembership: { findMany: vi.fn().mockResolvedValue([{ merchantId: "merchant", role: "OWNER", storeAccess: [] }, { merchantId: "merchant-2", role: "STAFF", storeAccess: [{ storeId: "store" }] }]) } };
    const service = new SocketRoomService(prisma as never);
    expect(await service.forUser("user")).toEqual(["user:user", "merchant:merchant", "merchant:merchant-2", "store:store"]);
  });
});
