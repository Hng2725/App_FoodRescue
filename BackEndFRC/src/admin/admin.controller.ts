import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiQuery, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { RequireRoles } from "../access/decorators/require-roles.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { GlobalRoleGuard } from "../access/guards/global-role.guard";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { AdminQueryService } from "./admin-query.service";
import { AdminService } from "./admin.service";
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- Nest needs runtime DTOs for query transformation and validation.
import { AdminAuditPageDto, AdminOffersPageDto, AdminReportsPageDto, AdminUsersPageDto } from "./dto/admin-page.dto";
import { AdminAuditLogsDto, AdminDashboardDto, AdminReportDto, AdminReportsDto, AdminSettingDto, AdminSettingsDto, AdminUserDto, AdminUsersDto } from "./dto/admin-responses.dto";
import { ModerateReportDto, ModerateResourceDto } from "./dto/moderate-report.dto";
import { ReviewVerificationDto } from "./dto/review-verification.dto";
import { UpdateSystemSettingDto, UpsertPlanDto } from "./dto/update-system-setting.dto";

@ApiTags("admin")
@ApiBearerAuth()
@Controller("admin")
@RequireRoles("ADMIN")
@UseGuards(AccessTokenGuard, GlobalRoleGuard)
export class AdminController {
  constructor(@Inject(AdminService) private readonly admin: AdminService, @Inject(AdminQueryService) private readonly queries: AdminQueryService) {}
  @Get("dashboard")
  @ApiEnvelopeResponse(200, AdminDashboardDto)
  dashboard() { return this.queries.dashboard(); }
  @Get("student-verifications") studentQueue() { return this.queries.studentQueue(); }
  @Post("student-verifications/:id/review") @ApiBody({ type: ReviewVerificationDto }) reviewStudent(@CurrentUser() user: AuthenticatedPrincipal, @Param("id", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @Body() input: ReviewVerificationDto) { return this.admin.reviewStudentVerification(user.userId, id, input); }
  @Get("store-verifications") storeQueue() { return this.queries.storeQueue(); }
  @Post("store-verifications/:id/review") @ApiBody({ type: ReviewVerificationDto }) reviewStore(@CurrentUser() user: AuthenticatedPrincipal, @Param("id", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @Body() input: ReviewVerificationDto) { return this.admin.reviewStoreVerification(user.userId, id, input); }
  @Get("reports")
  @ApiQuery({ name: "limit", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } })
  @ApiEnvelopeResponse(200, AdminReportsDto)
  reports(@Query() query: AdminReportsPageDto) { return this.queries.reportQueue(query); }

  @Post("reports/:id/moderate")
  @ApiBody({ type: ModerateReportDto })
  @ApiEnvelopeResponse(201, AdminReportDto)
  moderateReport(@CurrentUser() user: AuthenticatedPrincipal, @Param("id", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @Body() input: ModerateReportDto) { return this.admin.moderateReport(user.userId, id, input); }
  @Get("users")
  @ApiQuery({ name: "limit", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } })
  @ApiEnvelopeResponse(200, AdminUsersDto)
  users(@Query() query: AdminUsersPageDto) { return this.queries.users(query); }

  @Patch("users/:id/status")
  @ApiBody({ type: ModerateResourceDto })
  @ApiEnvelopeResponse(200, AdminUserDto)
  userStatus(@CurrentUser() user: AuthenticatedPrincipal, @Param("id", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @Body() input: ModerateResourceDto) {
    return this.admin.moderateUser(user.userId, id, input);
  }
  @Get("merchants") merchants() { return this.queries.merchants(); }
  @Get("stores") stores() { return this.queries.stores(); }
  @Get("offers")
  @ApiQuery({ name: "limit", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } })
  offers(@Query() query: AdminOffersPageDto) { return this.queries.offers(query); }
  @Patch("stores/:id/status") @ApiBody({ type: ModerateResourceDto }) storeStatus(@CurrentUser() user: AuthenticatedPrincipal, @Param("id", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @Body() input: ModerateResourceDto) { return this.admin.moderateStore(user.userId, id, input); }
  @Patch("offers/:id/status") @ApiBody({ type: ModerateResourceDto }) offerStatus(@CurrentUser() user: AuthenticatedPrincipal, @Param("id", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @Body() input: ModerateResourceDto) { return this.admin.moderateOffer(user.userId, id, input); }
  @Post("subscription-plans") @ApiBody({ type: UpsertPlanDto }) createPlan(@CurrentUser() user: AuthenticatedPrincipal, @Body() input: UpsertPlanDto) { return this.admin.createPlan(user.userId, input); }
  @Get("settings")
  @ApiEnvelopeResponse(200, AdminSettingsDto)
  settings() { return this.queries.settings(); }

  @Put("settings/:key")
  @ApiBody({ type: UpdateSystemSettingDto })
  @ApiEnvelopeResponse(200, AdminSettingDto)
  setting(@CurrentUser() user: AuthenticatedPrincipal, @Param("key") key: string, @Body() input: UpdateSystemSettingDto) {
    return this.admin.updateSetting(user.userId, key, input);
  }

  @Get("audit-logs")
  @ApiQuery({ name: "limit", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } })
  @ApiEnvelopeResponse(200, AdminAuditLogsDto)
  auditLogs(@Query() query: AdminAuditPageDto) { return this.queries.auditLogs(query); }
}
