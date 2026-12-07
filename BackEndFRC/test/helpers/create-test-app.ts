import type {
  INestApplication,
  InjectionToken,
  Type,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { bootstrapApplication } from "../../src/bootstrap";
import { DatabaseHealthService } from "../../src/database/database-health.service";

export interface CreateTestAppOptions {
  controllers?: Type<unknown>[];
  databaseHealth?: Pick<DatabaseHealthService, "check">;
  providerOverrides?: Array<{
    token: InjectionToken;
    value: unknown;
  }>;
}

export async function createTestApp(
  options: CreateTestAppOptions = {},
): Promise<INestApplication> {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL ??=
    "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test";
  process.env.JWT_ACCESS_SECRET ??=
    "test-access-secret-that-is-longer-than-32-characters";

  const { AppModule } = await import("../../src/app.module.js");
  const builder = Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers ?? [],
  });

  if (options.databaseHealth !== undefined) {
    builder
      .overrideProvider(DatabaseHealthService)
      .useValue(options.databaseHealth);
  }

  for (const override of options.providerOverrides ?? []) {
    builder.overrideProvider(override.token).useValue(override.value);
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication();
  app.useLogger(false);
  bootstrapApplication(app, { enableShutdownHooks: false });
  await app.init();
  return app;
}
