import { Body, Controller, Get, Inject, Param, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { RequireRoles } from "../access/decorators/require-roles.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { GlobalRoleGuard } from "../access/guards/global-role.guard";
import { AdminQueryService } from "./admin-query.service";
import { AdminService } from "./admin.service";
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
  @Get("dashboard") dashboard() { return this.queries.dashboard(); }
  @Get("student-verifications") studentQueue() { return this.queries.studentQueue(); }
  @Post("student-verifications/:id/review") @ApiBody({ type: ReviewVerificationDto }) reviewStudent(@CurrentUser() user: AuthenticatedPrincipal, @Param("id") id: string, @Body() input: ReviewVerificationDto) { return this.admin.reviewStudentVerification(user.userId, id, input); }
  @Get("store-verifications") storeQueue() { return this.queries.storeQueue(); }
  @Post("store-verifications/:id/review") @ApiBody({ type: ReviewVerificationDto }) reviewStore(@CurrentUser() user: AuthenticatedPrincipal, @Param("id") id: string, @Body() input: ReviewVerificationDto) { return this.admin.reviewStoreVerification(user.userId, id, input); }
  @Get("reports") reports() { return this.queries.reportQueue(); }
  @Post("reports/:id/moderate") @ApiBody({ type: ModerateReportDto }) moderateReport(@CurrentUser() user: AuthenticatedPrincipal, @Param("id") id: string, @Body() input: ModerateReportDto) { return this.admin.moderateReport(user.userId, id, input); }
  @Get("users") users() { return this.queries.users(); }
  @Patch("users/:id/status") @ApiBody({ type: ModerateResourceDto }) userStatus(@CurrentUser() user: AuthenticatedPrincipal, @Param("id") id: string, @Body() input: ModerateResourceDto) { return this.admin.moderateUser(user.userId, id, input); }
  @Get("merchants") merchants() { return this.queries.merchants(); }
  @Get("stores") stores() { return this.queries.stores(); }
  @Patch("stores/:id/status") @ApiBody({ type: ModerateResourceDto }) storeStatus(@CurrentUser() user: AuthenticatedPrincipal, @Param("id") id: string, @Body() input: ModerateResourceDto) { return this.admin.moderateStore(user.userId, id, input); }
  @Patch("offers/:id/status") @ApiBody({ type: ModerateResourceDto }) offerStatus(@CurrentUser() user: AuthenticatedPrincipal, @Param("id") id: string, @Body() input: ModerateResourceDto) { return this.admin.moderateOffer(user.userId, id, input); }
  @Post("subscription-plans") @ApiBody({ type: UpsertPlanDto }) createPlan(@CurrentUser() user: AuthenticatedPrincipal, @Body() input: UpsertPlanDto) { return this.admin.createPlan(user.userId, input); }
  @Put("settings/:key") @ApiBody({ type: UpdateSystemSettingDto }) setting(@CurrentUser() user: AuthenticatedPrincipal, @Param("key") key: string, @Body() input: UpdateSystemSettingDto) { return this.admin.updateSetting(user.userId, key, input); }
  @Get("audit-logs") auditLogs() { return this.queries.auditLogs(); }
}
