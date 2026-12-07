import { Body, Controller, Get, Inject, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { RequireRoles } from "../access/decorators/require-roles.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { GlobalRoleGuard } from "../access/guards/global-role.guard";
import { SubmitVerificationDto } from "./dto/submit-verification.dto";
import { UpdateStudentProfileDto } from "./dto/update-student-profile.dto";
import { StudentsService } from "./students.service";

@ApiTags("students")
@ApiBearerAuth()
@Controller("students")
@RequireRoles("STUDENT")
@UseGuards(AccessTokenGuard, GlobalRoleGuard)
export class StudentsController {
  constructor(
    @Inject(StudentsService) private readonly students: StudentsService,
  ) {}

  @Get("me")
  getMe(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.students.getMe(principal.userId);
  }

  @Patch("me")
  @ApiBody({ type: UpdateStudentProfileDto })
  updateMe(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() input: UpdateStudentProfileDto,
  ) {
    return this.students.updateMe(principal.userId, input);
  }

  @Post("me/verifications")
  @ApiBody({ type: SubmitVerificationDto })
  submitVerification(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() input: SubmitVerificationDto,
  ) {
    return this.students.submitVerification(principal.userId, input);
  }

  @Get("me/verifications")
  listVerifications(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.students.listVerifications(principal.userId);
  }

  @Get("me/impact")
  getImpact(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.students.getImpact(principal.userId);
  }
}
