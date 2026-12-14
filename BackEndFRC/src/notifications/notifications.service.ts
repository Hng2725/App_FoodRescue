import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import type { DevicePlatform } from "../generated/prisma/enums";
import type { NotificationPageDto } from "./dto/notification-responses.dto";
import { NotificationRepository } from "./repositories/notification.repository";

@Injectable()
export class NotificationsService {
  constructor(@Inject(NotificationRepository) private readonly notifications: NotificationRepository) {}

  async list(userId: string, cursor?: string, limit = 20): Promise<NotificationPageDto> {
    const capped = Math.min(Math.max(limit, 1), 100);
    const [rows, { unreadCount }] = await Promise.all([
      this.notifications.list(userId, cursor, capped),
      this.unreadCount(userId),
    ]);
    if (rows === null) throw this.notificationNotFound();
    const items = rows.slice(0, capped).map(({ data, ...row }) => ({
      ...row,
      data: typeof data === "object" && !Array.isArray(data) ? data : null,
    }));
    return { items, nextCursor: rows.length > capped ? items.at(-1)?.id ?? null : null, unreadCount };
  }

  async unreadCount(userId: string) {
    return { unreadCount: await this.notifications.unreadCount(userId) };
  }

  async markRead(userId: string, id: string) {
    const result = await this.notifications.markRead(userId, id, new Date());
    if (result.count === 0 && (await this.notifications.findOwnedNotification(userId, id)) === null) {
      throw this.notificationNotFound();
    }
    return result;
  }

  markAllRead(userId: string) { return this.notifications.markAllRead(userId, new Date()); }
  registerDevice(userId: string, token: string, platform: DevicePlatform) { return this.notifications.registerDevice(userId, token, platform); }

  async deactivateDevice(userId: string, id: string) {
    const result = await this.notifications.deactivateDevice(userId, id);
    if (result.count === 0) throw new AppError("NOT_FOUND", HttpStatus.NOT_FOUND, "Device not found");
    return result;
  }

  private notificationNotFound() {
    return new AppError("NOT_FOUND", HttpStatus.NOT_FOUND, "Notification not found");
  }
}
