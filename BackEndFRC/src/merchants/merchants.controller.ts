import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { CreateMerchantDto } from "./dto/create-merchant.dto";
import { CreateStoreDto } from "./dto/create-store.dto";
import { MerchantsService } from "./merchants.service";

const uuidParamPipe = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

@ApiTags("merchants")
@ApiBearerAuth()
@Controller("merchants")
@UseGuards(AccessTokenGuard)
export class MerchantsController {
  constructor(
    @Inject(MerchantsService) private readonly merchants: MerchantsService,
  ) {}

  @Get()
  listMyMerchants(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.merchants.listMyMerchants(principal.userId);
  }

  @Post()
  @ApiBody({ type: CreateMerchantDto })
  create(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() input: CreateMerchantDto,
  ) {
    return this.merchants.createMerchant(principal.userId, input);
  }

  @Post(":merchantId/verifications")
  submitVerification(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
  ) {
    return this.merchants.submitMerchantVerification(
      principal.userId,
      merchantId,
    );
  }

  @Get(":merchantId/stores")
  listStores(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
  ) {
    return this.merchants.listStores(principal.userId, merchantId);
  }

  @Post(":merchantId/stores")
  @ApiBody({ type: CreateStoreDto })
  createStore(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
    @Body() input: CreateStoreDto,
  ) {
    return this.merchants.createStore(principal.userId, merchantId, input);
  }
}
