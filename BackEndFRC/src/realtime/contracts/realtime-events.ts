export type RealtimeEventName = "order.created" | "order.status.updated" | "offer.stock.updated" | "offer.cancelled" | "notification.created" | "subscription.status.updated";
export interface RealtimeEvent<T = unknown> { event: RealtimeEventName; payload: T; occurredAt: string; }
