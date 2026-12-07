import { Body, Controller, Get, Inject, Patch, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { ProfileResponseDto } from "./dto/profile-response.dto";
import { UpdateMyProfileDto } from "./dto/update-my-profile.dto";
import { UsersService } from "./users.service";

@ApiTags("users")
@ApiBearerAuth()
@Controller("users")
@UseGuards(AccessTokenGuard)
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Get("me")
  @ApiEnvelopeResponse(200, ProfileResponseDto)
  getMe(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.users.getMe(principal.userId);
  }

  @Patch("me")
  @ApiBody({ type: UpdateMyProfileDto })
  @ApiEnvelopeResponse(200, ProfileResponseDto)
  updateMe(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() input: UpdateMyProfileDto,
  ) {
    return this.users.updateMe(principal.userId, input);
  }
}
