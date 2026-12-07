import { Controller, Get, HttpStatus, Inject } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { AppError } from "../common/errors/app-error";
import { ERROR_CODES } from "../common/errors/error-codes";
import { DatabaseHealthService } from "../database/database-health.service";

@ApiTags("Health")
@Controller("health")
export class HealthController {
  constructor(
    @Inject(DatabaseHealthService)
    private readonly databaseHealth: DatabaseHealthService,
  ) {}

  @Get("live")
  @ApiOperation({ summary: "Check whether the API process is alive" })
  live(): { status: "up" } {
    return { status: "up" };
  }

  @Get("ready")
  @ApiOperation({ summary: "Check whether API dependencies are ready" })
  async ready(): Promise<{ status: "up" }> {
    const health = await this.databaseHealth.check();
    if (health.status === "down") {
      throw new AppError(
        ERROR_CODES.DATABASE_UNAVAILABLE,
        HttpStatus.SERVICE_UNAVAILABLE,
        "Database is unavailable",
      );
    }

    return { status: "up" };
  }
}
