import { Inject, Injectable } from "@nestjs/common";
import type { Server } from "socket.io";
import type { DeliveryPresencePort } from "../notifications/ports/delivery-presence.port";
import type { RealtimePublisherPort } from "../notifications/ports/realtime-publisher.port";
import { SocketAuthMiddleware } from "./socket-auth.middleware";
import { SocketRoomService } from "./socket-room.service";

@Injectable()
export class SocketRealtimeAdapter implements RealtimePublisherPort, DeliveryPresencePort {
  private server?: Server;

  constructor(
    @Inject(SocketAuthMiddleware) private readonly auth: SocketAuthMiddleware,
    @Inject(SocketRoomService) private readonly rooms: SocketRoomService,
  ) {}

  attach(server: Server) { this.server = server; }

  async isOnline(userId: string) { return (await this.authorizedSockets(`user:${userId}`)).length > 0; }
  publishToUser(userId: string, event: string, payload: unknown) { return this.publish(`user:${userId}`, event, payload); }
  publishToStore(storeId: string, event: string, payload: unknown) { return this.publish(`store:${storeId}`, event, payload); }
  publishToMerchant(merchantId: string, event: string, payload: unknown) { return this.publish(`merchant:${merchantId}`, event, payload); }

  private async publish(room: string, event: string, payload: unknown) {
    for (const socket of await this.authorizedSockets(room)) socket.emit(event, payload);
  }

  private async authorizedSockets(room: string) {
    const sockets = await this.server?.in(room).fetchSockets() ?? [];
    const authorized = await Promise.all(sockets.map(async socket => {
      const { userId, sessionId, expiresAt } = socket.data as Record<string, unknown>;
      if (typeof userId !== "string" || typeof sessionId !== "string" || typeof expiresAt !== "number" ||
          expiresAt <= Date.now() || !await this.auth.hasActiveSession(userId, sessionId)) {
        socket.disconnect(true);
        return null;
      }
      if (room !== `user:${userId}` && !(await this.rooms.forUser(userId)).includes(room)) {
        socket.leave(room);
        return null;
      }
      return socket;
    }));
    return authorized.filter(socket => socket !== null);
  }
}
