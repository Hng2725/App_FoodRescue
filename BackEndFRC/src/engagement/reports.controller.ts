import { Body, Controller, Get, Inject, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiQuery, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { CreateReportDto } from "./dto/create-report.dto";
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- Nest needs runtime DTOs for query transformation and validation.
import { EngagementPageDto } from "./dto/engagement-page.dto";
import { ReportDto, ReportPageDto } from "./dto/engagement-response.dto";
import { ReportsService } from "./reports.service";

@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller()
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reports: ReportsService) {}

  @Post("reports")
  @ApiBody({ type: CreateReportDto })
  @ApiEnvelopeResponse(201, ReportDto)
  create(@CurrentUser() principal: AuthenticatedPrincipal, @Body() input: CreateReportDto) {
    return this.reports.create(principal.userId, input);
  }

  @Get("me/reports")
  @ApiQuery({ name: "limit", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } })
  @ApiEnvelopeResponse(200, ReportPageDto)
  list(@CurrentUser() principal: AuthenticatedPrincipal, @Query() query: EngagementPageDto) {
    return this.reports.listMine(principal.userId, query.cursor, query.limit);
  }
}
