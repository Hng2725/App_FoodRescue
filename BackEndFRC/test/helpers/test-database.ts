export function assertTestDatabaseUrl(databaseUrl: string): void {
  const parsed = new URL(databaseUrl);
  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ""));

  if (!databaseName.endsWith("_test")) {
    throw new Error(
      `Refusing to reset database: database name must end with _test (received ${databaseName || "<empty>"})`,
    );
  }
}

export interface TestDatabaseClient {
  $queryRawUnsafe<T>(query: string): Promise<T>;
  $executeRawUnsafe(query: string): Promise<number>;
}

export async function resetTestDatabase(
  database: TestDatabaseClient,
  databaseUrl: string,
): Promise<void> {
  assertTestDatabaseUrl(databaseUrl);

  const tables = await database.$queryRawUnsafe<Array<{ tablename: string }>>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY tablename",
  );
  if (tables.length === 0) {
    return;
  }

  const identifiers = tables
    .map(({ tablename }) => `"${tablename.replaceAll('"', '""')}"`)
    .join(", ");
  await database.$executeRawUnsafe(
    `TRUNCATE TABLE ${identifiers} RESTART IDENTITY CASCADE`,
  );
}
