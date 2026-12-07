import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AuthRepository } from "../../../src/auth/repositories/auth.repository";
import { PrismaService } from "../../../src/database/prisma.service";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("Google OAuth account linking", () => {
  let prisma: PrismaService;
  let repository: AuthRepository;

  beforeAll(async () => {
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    repository = new AuthRepository(prisma);
  });

  beforeEach(async () => resetTestDatabase(prisma, databaseUrl));
  afterAll(async () => prisma.$disconnect());

  it("returns the user already linked to the provider account", async () => {
    const first = await repository.findOrCreateGoogleUser({
      providerAccountId: "google-subject-1",
      email: "student@campus.edu.vn",
      displayName: "Campus Student",
      avatarUrl: null,
    });
    const again = await repository.findOrCreateGoogleUser({
      providerAccountId: "google-subject-1",
      email: "different@campus.edu.vn",
      displayName: "Changed Google Name",
      avatarUrl: null,
    });

    expect(again.id).toBe(first.id);
    await expect(prisma.user.count()).resolves.toBe(1);
  });

  it("links a verified matching email without creating another user", async () => {
    const local = await repository.createPendingStudent({
      email: "student@campus.edu.vn",
      passwordHash: "$argon2id$local-hash",
      displayName: "Local Student",
    });
    await prisma.user.update({
      where: { id: local.id },
      data: { status: "ACTIVE", emailVerifiedAt: new Date() },
    });

    const linked = await repository.findOrCreateGoogleUser({
      providerAccountId: "google-subject-1",
      email: "student@campus.edu.vn",
      displayName: "Google Student",
      avatarUrl: null,
    });

    expect(linked.id).toBe(local.id);
    await expect(prisma.user.count()).resolves.toBe(1);
    await expect(
      prisma.oAuthAccount.findUnique({
        where: {
          provider_providerAccountId: {
            provider: "google",
            providerAccountId: "google-subject-1",
          },
        },
      }),
    ).resolves.toMatchObject({ userId: local.id });
  });

  it("rejects a second Google account for the same user", async () => {
    await repository.findOrCreateGoogleUser({
      providerAccountId: "google-subject-1",
      email: "student@campus.edu.vn",
      displayName: "Campus Student",
      avatarUrl: null,
    });

    await expect(
      repository.findOrCreateGoogleUser({
        providerAccountId: "google-subject-2",
        email: "student@campus.edu.vn",
        displayName: "Campus Student",
        avatarUrl: null,
      }),
    ).rejects.toMatchObject({
      code: "AUTH_GOOGLE_ACCOUNT_CONFLICT",
      status: 409,
    });
  });

  it("creates a verified Google-only student with no password", async () => {
    const user = await repository.findOrCreateGoogleUser({
      providerAccountId: "google-subject-new",
      email: "google-only@campus.edu.vn",
      displayName: "Google Only",
      avatarUrl: null,
    });

    expect(user).toMatchObject({
      email: "google-only@campus.edu.vn",
      passwordHash: null,
      status: "ACTIVE",
      roles: ["STUDENT"],
    });
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
  });
});
