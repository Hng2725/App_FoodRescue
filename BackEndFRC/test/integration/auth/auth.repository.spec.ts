import { ConfigService } from "@nestjs/config";
import { describe, expect, it, vi } from "vitest";
import { afterAll, beforeAll, beforeEach } from "vitest";
import {
  AuthRepository,
  DuplicateEmailError,
} from "../../../src/auth/repositories/auth.repository";
import { PrismaService } from "../../../src/database/prisma.service";
import { resetTestDatabase } from "../../helpers/test-database";

function createPrismaMock() {
  const transaction = {
    user: {
      create: vi.fn().mockResolvedValue({
        id: "user-1",
        email: "student@campus.edu.vn",
        passwordHash: "$argon2id$hash",
        displayName: "Campus Student",
        status: "PENDING",
        emailVerifiedAt: null,
        roles: [{ role: "STUDENT" }],
      }),
    },
    refreshSession: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        userId: "user-1",
        familyId: "family-1",
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      create: vi.fn().mockResolvedValue({
        id: "session-next",
        userId: "user-1",
        familyId: "family-1",
        tokenHash: "next-hash",
        expiresAt: new Date("2026-11-26T00:00:00.000Z"),
        revokedAt: null,
        replacedBySessionId: null,
        reuseDetectedAt: null,
        userAgent: "vitest",
        ipAddress: "127.0.0.1",
        createdAt: new Date("2026-10-27T00:00:00.000Z"),
      }),
      update: vi.fn().mockResolvedValue({}),
    },
  };

  return {
    transaction,
    prisma: {
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      refreshSession: {
        create: vi.fn(),
        findUnique: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: vi.fn(async (callback: (tx: typeof transaction) => unknown) =>
        callback(transaction),
      ),
    },
  };
}

describe("AuthRepository", () => {
  it("creates the pending user, student role and profile atomically", async () => {
    const { prisma, transaction } = createPrismaMock();
    const repository = new AuthRepository(prisma as never);

    await repository.createPendingStudent({
      email: "student@campus.edu.vn",
      passwordHash: "$argon2id$hash",
      displayName: "Campus Student",
    });

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(transaction.user.create).toHaveBeenCalledWith({
      data: {
        email: "student@campus.edu.vn",
        passwordHash: "$argon2id$hash",
        displayName: "Campus Student",
        status: "PENDING",
        roles: { create: { role: "STUDENT" } },
        studentProfile: { create: {} },
      },
      include: { roles: { select: { role: true } } },
    });
  });

  it("rotates with one guarded transaction and links the replacement", async () => {
    const { prisma, transaction } = createPrismaMock();
    const repository = new AuthRepository(prisma as never);
    const rotatedAt = new Date("2026-10-27T00:00:00.000Z");
    const expiresAt = new Date("2026-11-26T00:00:00.000Z");

    const result = await repository.rotateRefreshSession({
      currentSessionId: "session-current",
      tokenHash: "next-hash",
      expiresAt,
      userAgent: "vitest",
      ipAddress: "127.0.0.1",
      rotatedAt,
    });

    expect(transaction.refreshSession.updateMany).toHaveBeenCalledWith({
      where: {
        id: "session-current",
        revokedAt: null,
        replacedBySessionId: null,
        expiresAt: { gt: rotatedAt },
      },
      data: { revokedAt: rotatedAt },
    });
    expect(transaction.refreshSession.create).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        familyId: "family-1",
        tokenHash: "next-hash",
        expiresAt,
        userAgent: "vitest",
        ipAddress: "127.0.0.1",
      },
    });
    expect(transaction.refreshSession.update).toHaveBeenCalledWith({
      where: { id: "session-current" },
      data: { replacedBySessionId: "session-next" },
    });
    expect(result).toMatchObject({ id: "session-next", familyId: "family-1" });
  });

  it("returns null when another request has already rotated the session", async () => {
    const { prisma, transaction } = createPrismaMock();
    transaction.refreshSession.updateMany.mockResolvedValueOnce({ count: 0 });
    const repository = new AuthRepository(prisma as never);

    await expect(
      repository.rotateRefreshSession({
        currentSessionId: "session-current",
        tokenHash: "next-hash",
        expiresAt: new Date("2026-11-26T00:00:00.000Z"),
        userAgent: null,
        ipAddress: null,
        rotatedAt: new Date("2026-10-27T00:00:00.000Z"),
      }),
    ).resolves.toBeNull();
    expect(transaction.refreshSession.create).not.toHaveBeenCalled();
  });

  it("marks every active session in a replayed family as compromised", async () => {
    const { prisma } = createPrismaMock();
    const repository = new AuthRepository(prisma as never);
    const detectedAt = new Date("2026-10-27T00:00:00.000Z");

    await repository.markRefreshFamilyCompromised(
      "family-1",
      "session-replayed",
      detectedAt,
    );

    expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { familyId: "family-1" },
      data: { revokedAt: detectedAt, reuseDetectedAt: detectedAt },
    });
  });
});

describe("AuthRepository with PostgreSQL", () => {
  const databaseUrl =
    process.env.TEST_DATABASE_URL ??
    "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";
  let prisma: PrismaService;
  let repository: AuthRepository;

  beforeAll(async () => {
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    repository = new AuthRepository(prisma);
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma, databaseUrl);
  });

  afterAll(async () => {
    if (prisma !== undefined) await prisma.$disconnect();
  });

  it("persists the student aggregate and enforces case-insensitive email uniqueness", async () => {
    const created = await repository.createPendingStudent({
      email: "student@campus.edu.vn",
      passwordHash: "$argon2id$test-hash",
      displayName: "Campus Student",
    });

    expect(created).toMatchObject({
      email: "student@campus.edu.vn",
      status: "PENDING",
      roles: ["STUDENT"],
    });
    await expect(
      repository.createPendingStudent({
        email: "STUDENT@CAMPUS.EDU.VN",
        passwordHash: "$argon2id$another-hash",
        displayName: "Duplicate Student",
      }),
    ).rejects.toBeInstanceOf(DuplicateEmailError);

    await expect(
      prisma.studentProfile.findUnique({ where: { userId: created.id } }),
    ).resolves.toMatchObject({ userId: created.id, verification: "PENDING" });
  });

  it("rotates once and marks every session in a replayed family", async () => {
    const user = await repository.createPendingStudent({
      email: "rotation@campus.edu.vn",
      passwordHash: "$argon2id$test-hash",
      displayName: "Rotation Student",
    });
    const familyId = "04cf360e-192d-48fa-956f-354225303fed";
    const current = await repository.createRefreshSession({
      userId: user.id,
      familyId,
      tokenHash: "current-token-hash",
      expiresAt: new Date(Date.now() + 60_000),
      userAgent: "integration-test",
      ipAddress: "127.0.0.1",
    });
    const rotatedAt = new Date();

    const replacement = await repository.rotateRefreshSession({
      currentSessionId: current.id,
      tokenHash: "replacement-token-hash",
      expiresAt: new Date(Date.now() + 120_000),
      userAgent: "integration-test",
      ipAddress: "127.0.0.1",
      rotatedAt,
    });

    expect(replacement).toMatchObject({ familyId, revokedAt: null });
    await expect(
      repository.rotateRefreshSession({
        currentSessionId: current.id,
        tokenHash: "replay-token-hash",
        expiresAt: new Date(Date.now() + 120_000),
        userAgent: null,
        ipAddress: null,
        rotatedAt: new Date(),
      }),
    ).resolves.toBeNull();

    const detectedAt = new Date();
    await repository.markRefreshFamilyCompromised(
      familyId,
      current.id,
      detectedAt,
    );
    const family = await prisma.refreshSession.findMany({
      where: { familyId },
      orderBy: { createdAt: "asc" },
    });
    expect(family).toHaveLength(2);
    expect(
      family.every(
        (session) =>
          session.revokedAt !== null && session.reuseDetectedAt !== null,
      ),
    ).toBe(true);
  });
});
