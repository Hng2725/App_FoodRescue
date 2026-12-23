import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { RequireRoles } from "../access/decorators/require-roles.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { GlobalRoleGuard } from "../access/guards/global-role.guard";
import { ReviewPaymentDto } from "./dto/review-payment.dto";
import { SubscriptionsService } from "./subscriptions.service";

@ApiTags("admin-subscriptions")
@ApiBearerAuth()
@Controller("admin/subscription-payments")
@RequireRoles("ADMIN")
@UseGuards(AccessTokenGuard, GlobalRoleGuard)
export class AdminSubscriptionsController {
  constructor(
    @Inject(SubscriptionsService)
    private readonly subscriptions: SubscriptionsService,
  ) {}

  @Get()
  list() {
    return this.subscriptions.listPendingPayments();
  }

  @Post(":paymentId/review")
  @ApiBody({ type: ReviewPaymentDto })
  review(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("paymentId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) paymentId: string,
    @Body() input: ReviewPaymentDto,
  ) {
    return this.subscriptions.reviewPayment(principal.userId, paymentId, input);
  }
}
