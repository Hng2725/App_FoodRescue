import { Body, Controller, Inject, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { CreateStoreDto } from "./dto/create-store.dto";
import { MerchantsService } from "./merchants.service";

@ApiTags("stores")
@ApiBearerAuth()
@Controller("stores")
@UseGuards(AccessTokenGuard)
export class StoresController {
  constructor(
    @Inject(MerchantsService) private readonly merchants: MerchantsService,
  ) {}

  @Patch(":storeId")
  @ApiBody({ type: CreateStoreDto })
  update(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("storeId") storeId: string,
    @Body() input: CreateStoreDto,
  ) {
    return this.merchants.updateStore(principal.userId, storeId, input);
  }

  @Post(":storeId/verifications")
  submitVerification(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("storeId") storeId: string,
  ) {
    return this.merchants.submitStoreVerification(principal.userId, storeId);
  }
}
