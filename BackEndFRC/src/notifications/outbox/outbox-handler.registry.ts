import { Inject, Injectable } from "@nestjs/common";
import type { ClaimedOutboxEvent } from "../repositories/notification.repository";
import { NotificationRepository } from "../repositories/notification.repository";
import { DELIVERY_PRESENCE_PORT, type DeliveryPresencePort } from "../ports/delivery-presence.port";
import { PUSH_NOTIFICATION_PORT, type PushNotificationPort } from "../ports/push-notification.port";
import { REALTIME_PUBLISHER_PORT, type RealtimePublisherPort } from "../ports/realtime-publisher.port";

@Injectable()
export class OutboxHandlerRegistry {
  constructor(
    @Inject(NotificationRepository) private readonly notifications: NotificationRepository,
    @Inject(PUSH_NOTIFICATION_PORT) private readonly push: PushNotificationPort,
    @Inject(REALTIME_PUBLISHER_PORT) private readonly realtime: RealtimePublisherPort,
    @Inject(DELIVERY_PRESENCE_PORT) private readonly presence: DeliveryPresencePort,
  ) {}
  async dispatch(event: ClaimedOutboxEvent) {
    const payload = event.payload as Record<string, unknown>;
    const userId = typeof payload.userId === "string" ? payload.userId : typeof payload.studentId === "string" ? payload.studentId : undefined;
    const storeId = typeof payload.storeId === "string" ? payload.storeId : undefined;
    if (storeId !== undefined) await this.realtime.publishToStore(storeId, event.eventType, payload);
    if (userId === undefined) return;
    const title = this.title(event.eventType);
    const notification = await this.notifications.createVisibleNotification({ userId, type: event.eventType, title, body: title, data: payload, dedupeKey: `${event.id}:in-app:${userId}` });
    await this.realtime.publishToUser(userId, "notification.created", notification);
    if (await this.presence.isOnline(userId)) return;
    const tokens = await this.notifications.activeTokens(userId);
    const result = await this.push.send(tokens, { title, body: title, data: { eventType: event.eventType, aggregateId: event.aggregateId } });
    if (result.invalidTokens?.length) await this.notifications.deactivateTokens(result.invalidTokens);
  }
  private title(eventType: string) { return ({ "order.created": "Đơn hàng đã được tạo", "order.status.updated": "Trạng thái đơn hàng đã thay đổi", "subscription.activated": "Gói đăng ký đã được kích hoạt" } as Record<string, string>)[eventType] ?? "FoodRescue Campus có cập nhật mới"; }
}
