import { Inject, Injectable } from "@nestjs/common";
import type { DevicePlatform } from "../../generated/prisma/enums";
import { PrismaService } from "../../database/prisma.service";

export interface ClaimedOutboxEvent { id: string; aggregateType: string; aggregateId: string; eventType: string; payload: unknown; attempts: number; }

@Injectable()
export class NotificationRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  list(userId: string, cursor?: string, limit = 20) { return this.prisma.notification.findMany({ where: { userId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: limit + 1, ...(cursor === undefined ? {} : { cursor: { id: cursor }, skip: 1 }) }); }
  unreadCount(userId: string) { return this.prisma.notification.count({ where: { userId, readAt: null } }); }
  markRead(userId: string, id: string, at: Date) { return this.prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: at } }); }
  markAllRead(userId: string, at: Date) { return this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: at } }); }
  registerDevice(userId: string, token: string, platform: DevicePlatform) { return this.prisma.deviceToken.upsert({ where: { token }, create: { userId, token, platform }, update: { userId, platform, isActive: true, lastSeenAt: new Date() } }); }
  deactivateDevice(userId: string, id: string) { return this.prisma.deviceToken.updateMany({ where: { id, userId }, data: { isActive: false } }); }
  activeTokens(userId: string) { return this.prisma.deviceToken.findMany({ where: { userId, isActive: true }, select: { token: true } }).then((items) => items.map(({ token }) => token)); }
  deactivateTokens(tokens: string[]) { return this.prisma.deviceToken.updateMany({ where: { token: { in: tokens } }, data: { isActive: false } }); }
  createVisibleNotification(input: { userId: string; type: string; title: string; body: string; data?: object; dedupeKey: string }) { return this.prisma.notification.upsert({ where: { dedupeKey: input.dedupeKey }, create: { userId: input.userId, channel: "IN_APP", type: input.type, title: input.title, body: input.body, data: input.data, dedupeKey: input.dedupeKey }, update: {} }); }

  claimBatch(limit: number, now = new Date(), leaseMs = 60_000): Promise<ClaimedOutboxEvent[]> {
    const leaseExpiresAt = new Date(now.getTime() + leaseMs);
    return this.prisma.$queryRaw<ClaimedOutboxEvent[]>`
      WITH candidates AS (
        SELECT "id" FROM "outbox_events"
        WHERE ("status" = 'PENDING' AND "availableAt" <= ${now})
           OR ("status" = 'PROCESSING' AND "leaseExpiresAt" <= ${now})
        ORDER BY "createdAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${limit}
      )
      UPDATE "outbox_events" AS event
      SET "status" = 'PROCESSING', "attempts" = event."attempts" + 1,
          "processingStartedAt" = ${now}, "leaseExpiresAt" = ${leaseExpiresAt}
      FROM candidates WHERE event."id" = candidates."id"
      RETURNING event."id", event."aggregateType", event."aggregateId", event."eventType", event."payload", event."attempts"
    `;
  }
  markProcessed(id: string, at: Date) { return this.prisma.outboxEvent.update({ where: { id }, data: { status: "PROCESSED", processedAt: at, leaseExpiresAt: null, lastError: null } }); }
  async reschedule(event: ClaimedOutboxEvent, error: string, now = new Date()) { const terminal = event.attempts >= 8; return this.prisma.outboxEvent.update({ where: { id: event.id }, data: { status: terminal ? "FAILED" : "PENDING", availableAt: new Date(now.getTime() + Math.min(3600, 2 ** event.attempts) * 1000), leaseExpiresAt: null, lastError: error.slice(0, 2000) } }); }
}
