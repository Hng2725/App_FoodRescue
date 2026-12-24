import { Inject } from "@nestjs/common";
import { ConnectedSocket, type OnGatewayConnection, type OnGatewayDisconnect, type OnGatewayInit, WebSocketGateway, WebSocketServer } from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import { SocketAuthMiddleware } from "./socket-auth.middleware";
import { SocketRealtimeAdapter } from "./socket-realtime.adapter";
import { SocketRoomService } from "./socket-room.service";

const DEFAULT_CORS_ORIGINS = "http://localhost:3000,http://localhost:8081,http://localhost:5173";

export function isAllowedRealtimeOrigin(
  origin: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (origin === undefined) return true;
  const allowedOrigins = new Set(
    (env.CORS_ORIGINS ?? DEFAULT_CORS_ORIGINS)
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );
  const publicUrl = env.APP_PUBLIC_URL ?? "http://localhost:3000";
  try {
    allowedOrigins.add(new URL(publicUrl).origin);
  } catch {
    // Ignore malformed APP_PUBLIC_URL and rely on explicit CORS_ORIGINS.
  }
  return allowedOrigins.has(origin);
}

@WebSocketGateway({
  namespace: "/realtime",
  cors: {
    credentials: true,
    origin(
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) {
      callback(null, isAllowedRealtimeOrigin(origin));
    },
  },
  transports: ["websocket", "polling"],
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server;
  constructor(@Inject(SocketAuthMiddleware) private readonly auth: SocketAuthMiddleware, @Inject(SocketRoomService) private readonly rooms: SocketRoomService, @Inject(SocketRealtimeAdapter) private readonly realtime: SocketRealtimeAdapter) {}
  afterInit(server: Server) { this.realtime.attach(server); }
  async handleConnection(client: Socket) {
    try {
      const claims = await this.auth.authenticate(client);
      const rooms = await this.rooms.forUser(claims.sub);
      if (!client.connected) return;
      client.data.userId = claims.sub;
      client.data.sessionId = claims.sid;
      client.data.expiresAt = claims.exp * 1_000;
      await client.join(rooms);
      if (client.connected) client.emit("realtime.ready", { rooms, resync: "Use REST after reconnect" });
    } catch {
      client.emit("realtime.error", { code: "UNAUTHORIZED" });
      client.disconnect(true);
    }
  }
  handleDisconnect(@ConnectedSocket() client: Socket) {
    delete client.data.userId;
    delete client.data.sessionId;
    delete client.data.expiresAt;
  }
}
