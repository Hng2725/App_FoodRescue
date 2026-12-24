import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiQuery, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { RequireRoles } from "../access/decorators/require-roles.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { GlobalRoleGuard } from "../access/guards/global-role.guard";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { CreateReviewDto } from "./dto/create-review.dto";
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- Nest needs runtime DTOs for query transformation and validation.
import { EngagementPageDto } from "./dto/engagement-page.dto";
import { ReviewDto, StoreReviewsPageDto } from "./dto/engagement-response.dto";
import { ReviewsService } from "./reviews.service";

@ApiTags("reviews")
@Controller()
export class ReviewsController {
  constructor(@Inject(ReviewsService) private readonly reviews: ReviewsService) {}

  @Post("orders/:orderId/review")
  @ApiBearerAuth()
  @RequireRoles("BUYER")
  @UseGuards(AccessTokenGuard, GlobalRoleGuard)
  @ApiBody({ type: CreateReviewDto })
  @ApiEnvelopeResponse(201, ReviewDto)
  create(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("orderId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) orderId: string,
    @Body() input: CreateReviewDto,
  ) {
    return this.reviews.create(principal.userId, orderId, input);
  }

  @Patch("reviews/:reviewId")
  @ApiBearerAuth()
  @RequireRoles("BUYER")
  @UseGuards(AccessTokenGuard, GlobalRoleGuard)
  @ApiBody({ type: CreateReviewDto })
  @ApiEnvelopeResponse(200, ReviewDto)
  update(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("reviewId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) reviewId: string,
    @Body() input: CreateReviewDto,
  ) {
    return this.reviews.update(principal.userId, reviewId, input);
  }

  @Get("stores/:storeId/reviews")
  @ApiQuery({ name: "limit", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } })
  @ApiEnvelopeResponse(200, StoreReviewsPageDto)
  list(
    @Param("storeId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) storeId: string,
    @Query() query: EngagementPageDto,
  ) {
    return this.reviews.listStore(storeId, query.cursor, query.limit);
  }
}
