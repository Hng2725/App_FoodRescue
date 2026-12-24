import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { SubmitPaymentDto } from "./dto/submit-payment.dto";
import { SubscriptionsService } from "./subscriptions.service";

const uuidParamPipe = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

@ApiTags("subscriptions")
@Controller()
export class SubscriptionsController {
  constructor(
    @Inject(SubscriptionsService)
    private readonly subscriptions: SubscriptionsService,
  ) {}

  @Get("subscription-plans")
  listPlans() {
    return this.subscriptions.listPlans();
  }

  @Get("merchants/:merchantId/subscription")
  @ApiBearerAuth()
  @UseGuards(AccessTokenGuard)
  getSubscription(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
  ) {
    return this.subscriptions.getMerchantSubscription(principal.userId, merchantId);
  }

  @Get("merchants/:merchantId/subscription-payments")
  @ApiBearerAuth()
  @UseGuards(AccessTokenGuard)
  listMerchantPayments(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
  ) {
    return this.subscriptions.listMerchantPayments(principal.userId, merchantId);
  }

  @Post("merchants/:merchantId/subscription-payments")
  @ApiBearerAuth()
  @ApiBody({ type: SubmitPaymentDto })
  @UseGuards(AccessTokenGuard)
  submitPayment(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("merchantId", uuidParamPipe) merchantId: string,
    @Body() input: SubmitPaymentDto,
  ) {
    return this.subscriptions.submitPayment(principal.userId, merchantId, input);
  }
}
