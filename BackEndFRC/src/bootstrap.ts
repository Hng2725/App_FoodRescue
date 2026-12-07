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
): void {
  const config = app.get(ConfigService);
  const allowedOrigins = config.get<string[]>("CORS_ORIGINS") ?? [];

  app.setGlobalPrefix("api");
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
  app.use(helmet());
  app.enableCors({
    credentials: true,
    origin(
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) {
      if (origin === undefined || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("CORS origin is not allowed"), false);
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
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("docs", app, document, {
    jsonDocumentUrl: "docs-json",
  });

  if (options.enableShutdownHooks !== false) {
    app.enableShutdownHooks();
  }
}
