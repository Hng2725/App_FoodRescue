import { Injectable } from "@nestjs/common";
import type { Server } from "socket.io";
import type { DeliveryPresencePort } from "../notifications/ports/delivery-presence.port";
import type { RealtimePublisherPort } from "../notifications/ports/realtime-publisher.port";

@Injectable()
export class SocketRealtimeAdapter implements RealtimePublisherPort, DeliveryPresencePort {
  private server?: Server;
  private readonly connections = new Map<string, number>();
  attach(server: Server) { this.server = server; }
  connected(userId: string) { this.connections.set(userId, (this.connections.get(userId) ?? 0) + 1); }
  disconnected(userId: string) { const remaining = (this.connections.get(userId) ?? 1) - 1; if (remaining <= 0) this.connections.delete(userId); else this.connections.set(userId, remaining); }
  async isOnline(userId: string) { return (this.connections.get(userId) ?? 0) > 0; }
  async publishToUser(userId: string, event: string, payload: unknown) { this.server?.to(`user:${userId}`).emit(event, payload); }
  async publishToStore(storeId: string, event: string, payload: unknown) { this.server?.to(`store:${storeId}`).emit(event, payload); }
  publishToMerchant(merchantId: string, event: string, payload: unknown) { this.server?.to(`merchant:${merchantId}`).emit(event, payload); }
}
