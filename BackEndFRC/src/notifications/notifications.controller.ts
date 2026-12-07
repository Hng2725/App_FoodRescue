import { Body, Controller, Delete, Get, Inject, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { DeviceTokenDto } from "./dto/device-token.dto";
import { NotificationsService } from "./notifications.service";

@ApiTags("notifications")
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller("me")
export class NotificationsController {
  constructor(@Inject(NotificationsService) private readonly notifications: NotificationsService) {}
  @Get("notifications") list(@CurrentUser() user: AuthenticatedPrincipal, @Query("cursor") cursor?: string, @Query("limit", new ParseIntPipe({ optional: true })) limit?: number) { return this.notifications.list(user.userId, cursor, limit); }
  @Patch("notifications/read-all") readAll(@CurrentUser() user: AuthenticatedPrincipal) { return this.notifications.markAllRead(user.userId); }
  @Patch("notifications/:id/read") read(@CurrentUser() user: AuthenticatedPrincipal, @Param("id") id: string) { return this.notifications.markRead(user.userId, id); }
  @Post("devices") @ApiBody({ type: DeviceTokenDto }) device(@CurrentUser() user: AuthenticatedPrincipal, @Body() input: DeviceTokenDto) { return this.notifications.registerDevice(user.userId, input.token, input.platform); }
  @Delete("devices/:id") deactivate(@CurrentUser() user: AuthenticatedPrincipal, @Param("id") id: string) { return this.notifications.deactivateDevice(user.userId, id); }
}
