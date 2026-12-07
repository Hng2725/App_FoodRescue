import { describe, expect, it, vi } from "vitest";
import {
  assertTestDatabaseUrl,
  resetTestDatabase,
} from "./test-database";

describe("test database safety", () => {
  it.each([
    "postgresql://user:secret@localhost:5432/foodrescue",
    "postgresql://user:secret@localhost:5432/foodrescue_test_shadow",
  ])("rejects reset for non-test database %s", async (databaseUrl) => {
    const database = {
      $queryRawUnsafe: vi.fn(),
      $executeRawUnsafe: vi.fn(),
    };

    expect(() => assertTestDatabaseUrl(databaseUrl)).toThrow(
      /database name must end with _test/i,
    );
    await expect(resetTestDatabase(database, databaseUrl)).rejects.toThrow(
      /database name must end with _test/i,
    );
    expect(database.$queryRawUnsafe).not.toHaveBeenCalled();
    expect(database.$executeRawUnsafe).not.toHaveBeenCalled();
  });
});
