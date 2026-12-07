import { Body, Controller, Get, Inject, Patch, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { UpdateMyProfileDto } from "./dto/update-my-profile.dto";
import { UsersService } from "./users.service";

@ApiTags("users")
@ApiBearerAuth()
@Controller("users")
@UseGuards(AccessTokenGuard)
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Get("me")
  getMe(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.users.getMe(principal.userId);
  }

  @Patch("me")
  @ApiBody({ type: UpdateMyProfileDto })
  updateMe(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() input: UpdateMyProfileDto,
  ) {
    return this.users.updateMe(principal.userId, input);
  }
}
