import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { AssignStoresDto } from "./dto/assign-stores.dto";
import { InviteStaffDto } from "./dto/invite-staff.dto";
import {
  AcceptInvitationDto,
  ChangeStaffRoleDto,
  TransferOwnershipDto,
} from "./dto/staff-actions.dto";
import { StaffService } from "./staff.service";

const uuidParamPipe = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

@ApiTags("staff")
@ApiBearerAuth()
@Controller("merchants/:merchantId/staff")
@UseGuards(AccessTokenGuard)
export class StaffController {
  constructor(@Inject(StaffService) private readonly staff: StaffService) {}

  @Get()
  list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
  ) {
    return this.staff.listStaff(principal.userId, merchantId);
  }

  @Post("invitations")
  @ApiBody({ type: InviteStaffDto })
  invite(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
    @Body() input: InviteStaffDto,
  ) {
    return this.staff.invite(principal.userId, merchantId, input);
  }

  @Patch(":membershipId/role")
  @ApiBody({ type: ChangeStaffRoleDto })
  changeRole(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
    @Param("membershipId", uuidParamPipe) membershipId: string,
    @Body() input: ChangeStaffRoleDto,
  ) {
    return this.staff.changeRole(
      principal.userId,
      merchantId,
      membershipId,
      input.role,
    );
  }

  @Put(":membershipId/stores")
  @ApiBody({ type: AssignStoresDto })
  assignStores(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
    @Param("membershipId", uuidParamPipe) membershipId: string,
    @Body() input: AssignStoresDto,
  ) {
    return this.staff.assignStores(
      principal.userId,
      merchantId,
      membershipId,
      input,
    );
  }

  @Delete(":membershipId")
  remove(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
    @Param("membershipId", uuidParamPipe) membershipId: string,
  ) {
    return this.staff.removeMember(
      principal.userId,
      merchantId,
      membershipId,
    );
  }

  @Post("transfer-ownership")
  @ApiBody({ type: TransferOwnershipDto })
  transfer(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
    @Body() input: TransferOwnershipDto,
  ) {
    return this.staff.transferOwnership(
      principal.userId,
      merchantId,
      input.targetMembershipId,
    );
  }
}

@ApiTags("staff-invitations")
@ApiBearerAuth()
@Controller("staff-invitations")
@UseGuards(AccessTokenGuard)
export class StaffInvitationsController {
  constructor(@Inject(StaffService) private readonly staff: StaffService) {}

  @Post(":token/accept")
  accept(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("token") token: string,
  ) {
    return this.staff.acceptInvitation(token, principal.userId);
  }

  @Post("accept")
  @ApiBody({ type: AcceptInvitationDto })
  acceptBody(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() input: AcceptInvitationDto,
  ) {
    return this.staff.acceptInvitation(input.token, principal.userId);
  }
}
