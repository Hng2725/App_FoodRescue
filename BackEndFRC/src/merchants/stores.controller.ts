import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { CreateStoreDto } from "./dto/create-store.dto";
import { StoreCancellationPoliciesDto, StoreCancellationPolicyDto, UpdateStoreCancellationPolicyDto } from "./dto/store-cancellation-policy.dto";
import { MerchantsService } from "./merchants.service";

@ApiTags("stores")
@ApiBearerAuth()
@Controller()
@UseGuards(AccessTokenGuard)
export class StoresController {
  constructor(
    @Inject(MerchantsService) private readonly merchants: MerchantsService,
  ) {}

  @Get("me/store-cancellation-policies")
  @ApiEnvelopeResponse(200, StoreCancellationPoliciesDto)
  listCancellationPolicies(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.merchants.listCancellationPolicies(principal.userId);
  }

  @Put("stores/:storeId/cancellation-policy")
  @ApiBody({ type: UpdateStoreCancellationPolicyDto })
  @ApiEnvelopeResponse(200, StoreCancellationPolicyDto)
  updateCancellationPolicy(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("storeId", ParseUUIDPipe) storeId: string,
    @Body() input: UpdateStoreCancellationPolicyDto,
  ) {
    return this.merchants.updateCancellationPolicy(principal.userId, storeId, input.cutoffMinutes);
  }

  @Patch("stores/:storeId")
  @ApiBody({ type: CreateStoreDto })
  update(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("storeId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) storeId: string,
    @Body() input: CreateStoreDto,
  ) {
    return this.merchants.updateStore(principal.userId, storeId, input);
  }

  @Post("stores/:storeId/verifications")
  submitVerification(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("storeId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) storeId: string,
  ) {
    return this.merchants.submitStoreVerification(principal.userId, storeId);
  }
}
