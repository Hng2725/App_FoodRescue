import "reflect-metadata";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import { bootstrapApplication } from "../src/bootstrap";

async function main() {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL ??= "postgresql://export:export@127.0.0.1:1/export";
  process.env.JWT_ACCESS_SECRET ??= "offline-swagger-export-placeholder";
  const { AppModule } = await import("../src/app.module.js");
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  try {
    const document = bootstrapApplication(app, { enableShutdownHooks: false });
    for (const path of ["/api/v1/auth/register", "/api/v1/auth/web/login", "/api/v1/orders"]) {
      if (document.paths[path] === undefined) throw new Error("Missing OpenAPI path " + path);
    }
  const output = resolve("openapi.json");
    await writeFile(output, JSON.stringify(document, null, 2) + "\n");
    console.log("OpenAPI written to " + output);
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
