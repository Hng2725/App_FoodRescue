import {
  Controller,
  Get,
  type INestApplication,
  Query,
} from "@nestjs/common";
import { Type } from "class-transformer";
import { IsInt, Min } from "class-validator";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "../helpers/create-test-app";

class ProbeQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit!: number;
}

@Controller("test-probes")
class PlatformProbeController {
  @Get("validation")
  validation(@Query() query: ProbeQueryDto): ProbeQueryDto {
    return query;
  }

  @Get("unexpected-error")
  unexpectedError(): never {
    throw new Error(
      "postgresql://foodrescue:secret@localhost:5432/foodrescue",
    );
  }
}

describe("HTTP platform conventions", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp({
      controllers: [PlatformProbeController],
      databaseHealth: { check: async () => ({ status: "down" as const }) },
    });
  });

  afterAll(async () => {
    if (app !== undefined) {
      await app.close();
    }
  });

  it("returns the liveness status in the standard success envelope", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/v1/health/live")
      .expect(200);

    expect(response.body).toEqual({
      data: { status: "up" },
      meta: { requestId: expect.any(String) },
    });
  });

  it("returns 503 when the database readiness check is down", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/v1/health/ready")
      .expect(503);

    expect(response.body).toMatchObject({
      error: { code: "DATABASE_UNAVAILABLE" },
      meta: { requestId: expect.any(String) },
    });
  });

  it("rejects invalid and unknown query values", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/v1/test-probes/validation")
      .query({ limit: 0, unexpected: "not-allowed" })
      .expect(400);

    expect(response.body).toMatchObject({
      error: { code: "VALIDATION_ERROR" },
      meta: { requestId: expect.any(String) },
    });
  });

  it("maps unexpected errors without leaking secrets or stack traces", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/v1/test-probes/unexpected-error")
      .expect(500);

    expect(response.body).toMatchObject({
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred",
      },
      meta: { requestId: expect.any(String) },
    });
    expect(JSON.stringify(response.body)).not.toContain("postgresql://");
    expect(JSON.stringify(response.body)).not.toContain("Error:");
  });
});
