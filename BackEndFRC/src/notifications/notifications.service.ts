import { Inject, Injectable } from "@nestjs/common";
import type { DevicePlatform } from "../generated/prisma/enums";
import { NotificationRepository } from "./repositories/notification.repository";

@Injectable()
export class NotificationsService {
  constructor(@Inject(NotificationRepository) private readonly notifications: NotificationRepository) {}
  async list(userId: string, cursor?: string, limit = 20) { const capped = Math.min(Math.max(limit, 1), 100); const rows = await this.notifications.list(userId, cursor, capped); const hasMore = rows.length > capped; const items = rows.slice(0, capped); return { items, nextCursor: hasMore ? items.at(-1)?.id ?? null : null, unreadCount: await this.notifications.unreadCount(userId) }; }
  markRead(userId: string, id: string) { return this.notifications.markRead(userId, id, new Date()); }
  markAllRead(userId: string) { return this.notifications.markAllRead(userId, new Date()); }
  registerDevice(userId: string, token: string, platform: DevicePlatform) { return this.notifications.registerDevice(userId, token, platform); }
  deactivateDevice(userId: string, id: string) { return this.notifications.deactivateDevice(userId, id); }
}
