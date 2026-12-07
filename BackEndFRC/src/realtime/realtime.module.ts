import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { RealtimeGateway } from "./realtime.gateway";
import { SocketAuthMiddleware } from "./socket-auth.middleware";
import { SocketRealtimeAdapter } from "./socket-realtime.adapter";
import { SocketRoomService } from "./socket-room.service";

@Module({ imports: [AuthModule], providers: [RealtimeGateway, SocketAuthMiddleware, SocketRoomService, SocketRealtimeAdapter], exports: [SocketRealtimeAdapter] })
export class RealtimeModule {}
