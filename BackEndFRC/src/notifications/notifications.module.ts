import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AccessModule } from "../access/access.module";
import { RealtimeModule } from "../realtime/realtime.module";
import { SocketRealtimeAdapter } from "../realtime/socket-realtime.adapter";
import { FirebasePushAdapter } from "./adapters/firebase-push.adapter";
import { NotificationsController } from "./notifications.controller";
import { NotificationsService } from "./notifications.service";
import { OutboxHandlerRegistry } from "./outbox/outbox-handler.registry";
import { OutboxWorkerService } from "./outbox/outbox-worker.service";
import { DELIVERY_PRESENCE_PORT } from "./ports/delivery-presence.port";
import { NoopPushNotificationAdapter, PUSH_NOTIFICATION_PORT } from "./ports/push-notification.port";
import { REALTIME_PUBLISHER_PORT } from "./ports/realtime-publisher.port";
import { NotificationRepository } from "./repositories/notification.repository";

@Module({
  imports: [AccessModule, RealtimeModule], controllers: [NotificationsController],
  providers: [NotificationRepository, NotificationsService, OutboxHandlerRegistry, OutboxWorkerService,
    { provide: PUSH_NOTIFICATION_PORT, inject: [ConfigService], useFactory: (config: ConfigService) => config.get<string>("FIREBASE_SERVICE_ACCOUNT_JSON") === undefined ? new NoopPushNotificationAdapter() : new FirebasePushAdapter(config.get<string>("FIREBASE_SERVICE_ACCOUNT_JSON")) },
    { provide: REALTIME_PUBLISHER_PORT, useExisting: SocketRealtimeAdapter },
    { provide: DELIVERY_PRESENCE_PORT, useExisting: SocketRealtimeAdapter },
  ],
  exports: [NotificationRepository, NotificationsService, OutboxWorkerService, REALTIME_PUBLISHER_PORT, DELIVERY_PRESENCE_PORT],
})
export class NotificationsModule {}
