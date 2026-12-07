import { Body, Controller, Get, Inject, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { CreateReviewDto } from "./dto/create-review.dto";
import { ReviewsService } from "./reviews.service";

@ApiTags("reviews")
@Controller()
export class ReviewsController {
  constructor(@Inject(ReviewsService) private readonly reviews: ReviewsService) {}
  @Post("orders/:orderId/review") @ApiBearerAuth() @UseGuards(AccessTokenGuard) @ApiBody({ type: CreateReviewDto }) create(@CurrentUser() principal: AuthenticatedPrincipal, @Param("orderId") orderId: string, @Body() input: CreateReviewDto) { return this.reviews.create(principal.userId, orderId, input); }
  @Patch("reviews/:reviewId") @ApiBearerAuth() @UseGuards(AccessTokenGuard) @ApiBody({ type: CreateReviewDto }) update(@CurrentUser() principal: AuthenticatedPrincipal, @Param("reviewId") reviewId: string, @Body() input: CreateReviewDto) { return this.reviews.update(principal.userId, reviewId, input); }
  @Get("stores/:storeId/reviews") list(@Param("storeId") storeId: string) { return this.reviews.listStore(storeId); }
}
