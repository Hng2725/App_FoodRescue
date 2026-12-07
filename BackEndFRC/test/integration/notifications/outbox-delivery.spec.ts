import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { NotificationRepository } from "../../../src/notifications/repositories/notification.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("durable outbox delivery", () => {
  let prisma: PrismaService;
  let repository: NotificationRepository;
  let userId: string;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    userId = (await prisma.user.create({ data: { email: "outbox@campus.edu.vn", displayName: "Outbox", status: "ACTIVE", roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } })).id;
    repository = new NotificationRepository(prisma);
  });

  afterAll(async () => prisma.$disconnect());

  it("lets racing workers claim an event once and reclaims an expired lease", async () => {
    const event = await prisma.outboxEvent.create({ data: { aggregateType: "Order", aggregateId: "order", eventType: "order.created", payload: { studentId: userId } } });
    const claims = await Promise.all([repository.claimBatch(1), repository.claimBatch(1)]);
    expect(claims.flat().filter(({ id }) => id === event.id)).toHaveLength(1);
    await prisma.outboxEvent.update({ where: { id: event.id }, data: { leaseExpiresAt: new Date(Date.now() - 1000) } });
    expect((await repository.claimBatch(1))[0]?.id).toBe(event.id);
  });

  it("deduplicates visible notification creation after a worker crash", async () => {
    const input = { userId, type: "order.created", title: "Order", body: "Created", dedupeKey: "event:visible" };
    const first = await repository.createVisibleNotification(input);
    const replay = await repository.createVisibleNotification(input);
    expect(replay.id).toBe(first.id);
    expect(await prisma.notification.count({ where: { dedupeKey: input.dedupeKey } })).toBe(1);
  });
});
