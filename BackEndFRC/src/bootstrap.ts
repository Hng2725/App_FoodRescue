import {
  type INestApplication,
  ValidationPipe,
  VersioningType,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { ApiExceptionFilter } from "./common/filters/api-exception.filter";
import { RequestContextInterceptor } from "./common/interceptors/request-context.interceptor";
import { ResponseEnvelopeInterceptor } from "./common/interceptors/response-envelope.interceptor";

export interface BootstrapOptions {
  enableShutdownHooks?: boolean;
}

export function bootstrapApplication(
  app: INestApplication,
  options: BootstrapOptions = {},
) {
  const config = app.get(ConfigService);
  const allowedOrigins = new Set(config.get<string[]>("CORS_ORIGINS") ?? []);
  allowedOrigins.add(new URL(config.getOrThrow<string>("APP_PUBLIC_URL")).origin);
  const trustedProxies = config.get<string[]>("TRUSTED_PROXIES") ?? [];
  if (trustedProxies.length > 0) {
    const express = app.getHttpAdapter().getInstance() as { set(name: string, value: string[]): void };
    express.set("trust proxy", trustedProxies);
  }

  app.setGlobalPrefix("api");
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
  app.use(helmet());
  app.enableCors({
    credentials: true,
    origin(
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) {
      if (origin === undefined || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  });
  app.useGlobalPipes(
    new ValidationPipe({
      forbidNonWhitelisted: true,
      transform: true,
      whitelist: true,
    }),
  );
  app.useGlobalInterceptors(
    new RequestContextInterceptor(),
    new ResponseEnvelopeInterceptor(),
  );
  app.useGlobalFilters(new ApiExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle("FoodRescue Campus API")
    .setDescription("REST API for FoodRescue Campus mobile and web clients")
    .setVersion("1.0")
    .addBearerAuth()
    .addCookieAuth("frc_refresh", { type: "apiKey" }, "frc_refresh")
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("docs", app, document, {
    jsonDocumentUrl: "docs-json",
  });

  if (options.enableShutdownHooks !== false) {
    app.enableShutdownHooks();
  }
  return document;
}
