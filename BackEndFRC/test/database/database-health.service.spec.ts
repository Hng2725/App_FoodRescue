import { describe, expect, it, vi } from "vitest";
import { DatabaseHealthService } from "../../src/database/database-health.service";

describe("DatabaseHealthService", () => {
  it("reports an available database", async () => {
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([{ ok: 1 }]) };
    const health = new DatabaseHealthService(prisma as never);

    await expect(health.check()).resolves.toEqual({ status: "up" });
  });

  it("reports the database error without leaking connection details", async () => {
    const prisma = {
      $queryRaw: vi.fn().mockRejectedValue(new Error("password=super-secret")),
    };
    const health = new DatabaseHealthService(prisma as never);

    await expect(health.check()).resolves.toEqual({ status: "down" });
  });
});
