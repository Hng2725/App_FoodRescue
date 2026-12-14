import { Inject, Injectable } from "@nestjs/common";
import { isUUID } from "class-validator";
import type { ClaimedOutboxEvent } from "../repositories/notification.repository";
import { NotificationRepository } from "../repositories/notification.repository";
import { DELIVERY_PRESENCE_PORT, type DeliveryPresencePort } from "../ports/delivery-presence.port";
import { PUSH_NOTIFICATION_PORT, type PushNotificationPort } from "../ports/push-notification.port";
import { REALTIME_PUBLISHER_PORT, type RealtimePublisherPort } from "../ports/realtime-publisher.port";

const orderStatuses: Record<string, string> = {
  PENDING: "Đơn của bạn đang chờ xác nhận.",
  CONFIRMED: "Cửa hàng đã xác nhận đơn của bạn.",
  READY_FOR_PICKUP: "Đơn của bạn đã sẵn sàng để nhận.",
  COMPLETED: "Đơn của bạn đã hoàn tất.",
  CANCELLED: "Đơn của bạn đã được hủy.",
  EXPIRED: "Đơn của bạn đã hết hạn nhận.",
};

function uuid(value: unknown) {
  return typeof value === "string" && isUUID(value) ? value : undefined;
}

@Injectable()
export class OutboxHandlerRegistry {
  constructor(
    @Inject(NotificationRepository) private readonly notifications: NotificationRepository,
    @Inject(PUSH_NOTIFICATION_PORT) private readonly push: PushNotificationPort,
    @Inject(REALTIME_PUBLISHER_PORT) private readonly realtime: RealtimePublisherPort,
    @Inject(DELIVERY_PRESENCE_PORT) private readonly presence: DeliveryPresencePort,
  ) {}

  async dispatch(event: ClaimedOutboxEvent) {
    if (typeof event.payload !== "object" || event.payload === null || Array.isArray(event.payload)) return;
    const payload = event.payload as Record<string, unknown>;
    const recipient = uuid(payload.userId) ?? uuid(payload.buyerId) ?? uuid(payload.studentId);
    const merchantId = uuid(payload.merchantId);
    const subscription = event.eventType === "subscription.activated";
    const orderCreated = event.eventType === "order.created";
    const orderUpdated = event.eventType === "order.status.updated";
    if (!subscription && !orderCreated && !orderUpdated) return;

    const recipients = recipient !== undefined
      ? [await this.notifications.eligibleRecipient(recipient)].filter((id): id is string => id !== undefined)
      : subscription && merchantId !== undefined
        ? await this.notifications.subscriptionRecipients(merchantId)
        : [];

    const orderId = uuid(payload.orderId ?? event.aggregateId);
    const storeId = uuid(payload.storeId);
    const from = typeof payload.from === "string" ? payload.from : undefined;
    const to = typeof payload.to === "string" ? payload.to : undefined;
    if ((orderCreated || orderUpdated) && storeId !== undefined && orderId !== undefined) {
      await this.realtime.publishToStore(storeId, event.eventType, { orderId, storeId, ...(from && { from }), ...(to && { to }) });
    }

    const title = subscription ? "Gói đăng ký đã được kích hoạt" : orderCreated ? "Đơn hàng đã được tạo" : "Đơn hàng có cập nhật";
    const body = subscription
      ? "Gói đăng ký của cửa hàng đã có hiệu lực."
      : orderCreated ? "Kiểm tra chi tiết đơn để biết thời gian và địa điểm nhận."
        : (to && Object.hasOwn(orderStatuses, to) ? orderStatuses[to]! : "Mở chi tiết đơn để xem trạng thái mới.");
    const subscriptionId = uuid(payload.subscriptionId ?? event.aggregateId);
    const data = subscription
      ? { ...(merchantId && { merchantId }), ...(subscriptionId && { subscriptionId }) }
      : { ...(orderId && { orderId }), ...(storeId && { storeId }), ...(to && { to }) };

    const notifications = await Promise.all(recipients.map(userId => this.notifications.createVisibleNotification({
      userId, type: event.eventType, title, body, data, dedupeKey: `${event.id}:in-app:${userId}`,
    })));
    for (const notification of notifications) {
      const { userId } = notification;
      await this.realtime.publishToUser(userId, "notification.created", { id: notification.id });
      if (await this.presence.isOnline(userId)) continue;
      const tokens = await this.notifications.activeTokens(userId);
      if (tokens.length === 0) continue;
      const result = await this.push.send(tokens, {
        title: "FoodRescue Campus",
        body: "Bạn có thông báo mới.",
        data: { screen: "notifications" },
        collapseKey: event.id,
      });
      if (result.invalidTokens?.length) await this.notifications.deactivateTokens(userId, result.invalidTokens);
    }
  }
}
