import { describe, expect, it, vi } from "vitest";
import { SocketRealtimeAdapter } from "../../../src/realtime/socket-realtime.adapter";

describe("SocketRealtimeAdapter", () => {
  it("rechecks session and branch access before broadcasting to existing sockets", async () => {
    const makeSocket = (userId: string) => ({
      data: { userId, sessionId: `${userId}-session`, expiresAt: Date.now() + 60_000 },
      emit: vi.fn(), leave: vi.fn(), disconnect: vi.fn(),
    });
    const member = makeSocket("member");
    const revokedSession = makeSocket("revoked");
    const removedMember = makeSocket("removed");
    const auth = { hasActiveSession: vi.fn(async (userId: string) => userId !== "revoked") };
    const rooms = { forUser: vi.fn(async (userId: string) => userId === "member" ? ["store:branch"] : []) };
    const server = { in: vi.fn(() => ({ fetchSockets: async () => [member, revokedSession, removedMember] })) };
    const adapter = new SocketRealtimeAdapter(auth as never, rooms as never);
    adapter.attach(server as never);

    await adapter.publishToStore("branch", "order.created", { orderId: "order" });

    expect(server.in).toHaveBeenCalledWith("store:branch");
    expect(member.emit).toHaveBeenCalledWith("order.created", { orderId: "order" });
    expect(revokedSession.disconnect).toHaveBeenCalledWith(true);
    expect(revokedSession.emit).not.toHaveBeenCalled();
    expect(removedMember.leave).toHaveBeenCalledWith("store:branch");
    expect(removedMember.emit).not.toHaveBeenCalled();
  });
});
