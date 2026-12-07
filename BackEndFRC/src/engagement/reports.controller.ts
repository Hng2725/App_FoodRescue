import { Body, Controller, Get, Inject, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { CreateReportDto } from "./dto/create-report.dto";
import { ReportsService } from "./reports.service";

@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller()
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reports: ReportsService) {}
  @Post("reports") @ApiBody({ type: CreateReportDto }) create(@CurrentUser() principal: AuthenticatedPrincipal, @Body() input: CreateReportDto) { return this.reports.create(principal.userId, input); }
  @Get("me/reports") list(@CurrentUser() principal: AuthenticatedPrincipal) { return this.reports.listMine(principal.userId); }
}
