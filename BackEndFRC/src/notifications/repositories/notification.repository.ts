import { Inject, Injectable } from "@nestjs/common";
import type { DevicePlatform } from "../../generated/prisma/enums";
import { PrismaService } from "../../database/prisma.service";
import type { Prisma } from "../../generated/prisma/client";

export interface ClaimedOutboxEvent { id: string; aggregateType: string; aggregateId: string; eventType: string; payload: unknown; attempts: number; }

@Injectable()
export class NotificationRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list(userId: string, cursor: string | undefined, limit: number) {
    const anchor = cursor === undefined ? undefined : await this.findOwnedNotification(userId, cursor);
    if (anchor === null) return null;
    return this.prisma.notification.findMany({
      where: {
        userId, channel: "IN_APP",
        ...(anchor && { OR: [{ createdAt: { lt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { lt: anchor.id } }] }),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: { id: true, type: true, title: true, body: true, data: true, readAt: true, createdAt: true },
    });
  }

  findOwnedNotification(userId: string, id: string) {
    return this.prisma.notification.findFirst({
      where: { id, userId, channel: "IN_APP" }, select: { id: true, createdAt: true },
    });
  }

  unreadCount(userId: string) { return this.prisma.notification.count({ where: { userId, channel: "IN_APP", readAt: null } }); }
  markRead(userId: string, id: string, at: Date) { return this.prisma.notification.updateMany({ where: { id, userId, channel: "IN_APP", readAt: null }, data: { readAt: at } }); }
  markAllRead(userId: string, at: Date) { return this.prisma.notification.updateMany({ where: { userId, channel: "IN_APP", readAt: null }, data: { readAt: at } }); }

  registerDevice(userId: string, token: string, platform: DevicePlatform) {
    return this.prisma.deviceToken.upsert({
      where: { token },
      create: { userId, token, platform },
      update: { userId, platform, isActive: true, lastSeenAt: new Date() },
      select: { id: true, platform: true, isActive: true },
    });
  }

  deactivateDevice(userId: string, id: string) { return this.prisma.deviceToken.updateMany({ where: { id, userId }, data: { isActive: false } }); }
  activeTokens(userId: string) { return this.prisma.deviceToken.findMany({ where: { userId, isActive: true }, select: { token: true } }).then((items) => items.map(({ token }) => token)); }
  deactivateTokens(userId: string, tokens: string[]) { return this.prisma.deviceToken.updateMany({ where: { userId, token: { in: tokens } }, data: { isActive: false } }); }

  async eligibleRecipient(userId: string) {
    return (await this.prisma.user.findFirst({
      where: { id: userId, status: "ACTIVE", emailVerifiedAt: { not: null } }, select: { id: true },
    }))?.id;
  }

  async subscriptionRecipients(merchantId: string) {
    const memberships = await this.prisma.merchantMembership.findMany({
      where: {
        merchantId, role: "OWNER", status: "ACTIVE", merchant: { deletedAt: null },
        user: { status: "ACTIVE", emailVerifiedAt: { not: null } },
      },
      select: { userId: true },
    });
    return memberships.map(({ userId }) => userId);
  }

  createVisibleNotification(input: { userId: string; type: string; title: string; body: string; data?: Prisma.InputJsonObject; dedupeKey: string }) {
    return this.prisma.notification.upsert({
      where: { dedupeKey: input.dedupeKey },
      create: { ...input, channel: "IN_APP", status: "SENT", sentAt: new Date() },
      update: {},
    });
  }

  claimBatch(limit: number, now = new Date(), leaseMs = 60_000): Promise<ClaimedOutboxEvent[]> {
    const leaseExpiresAt = new Date(now.getTime() + leaseMs);
    return this.prisma.$queryRaw<ClaimedOutboxEvent[]>`
      WITH candidates AS (
        SELECT "id" FROM "outbox_events"
        WHERE ("status" = 'PENDING' AND "availableAt" <= ${now})
           OR ("status" = 'PROCESSING' AND "leaseExpiresAt" <= ${now})
        ORDER BY "createdAt" ASC, "id" ASC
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

  markProcessed(event: ClaimedOutboxEvent, at: Date) {
    return this.prisma.outboxEvent.updateMany({
      where: { id: event.id, attempts: event.attempts, status: "PROCESSING" },
      data: { status: "PROCESSED", processedAt: at, leaseExpiresAt: null, lastError: null },
    });
  }

  reschedule(event: ClaimedOutboxEvent, error: string, now = new Date()) {
    const terminal = event.attempts >= 8;
    return this.prisma.outboxEvent.updateMany({
      where: { id: event.id, attempts: event.attempts, status: "PROCESSING" },
      data: {
        status: terminal ? "FAILED" : "PENDING",
        availableAt: new Date(now.getTime() + Math.min(3600, 2 ** event.attempts) * 1000),
        leaseExpiresAt: null,
        lastError: error.slice(0, 2000),
      },
    });
  }
}
