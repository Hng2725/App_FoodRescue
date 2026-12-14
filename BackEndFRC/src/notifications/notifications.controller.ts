import { Body, Controller, Delete, Get, Inject, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiQuery, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { DeviceTokenDto } from "./dto/device-token.dto";
import { NotificationPageDto, NotificationUnreadCountDto, NotificationUpdateDto, RegisteredDeviceDto } from "./dto/notification-responses.dto";
import { NotificationsService } from "./notifications.service";

@ApiTags("notifications")
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller("me")
export class NotificationsController {
  constructor(@Inject(NotificationsService) private readonly notifications: NotificationsService) {}

  @Get("notifications")
  @ApiQuery({ name: "cursor", required: false, schema: { type: "string", format: "uuid" } })
  @ApiQuery({ name: "limit", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } })
  @ApiEnvelopeResponse(200, NotificationPageDto)
  list(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query("cursor", new ParseUUIDPipe({ optional: true })) cursor?: string,
    @Query("limit", new ParseIntPipe({ optional: true })) limit?: number,
  ) {
    return this.notifications.list(user.userId, cursor, limit);
  }

  @Get("notifications/unread-count")
  @ApiEnvelopeResponse(200, NotificationUnreadCountDto)
  unreadCount(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.notifications.unreadCount(user.userId);
  }

  @Patch("notifications/read-all")
  @ApiEnvelopeResponse(200, NotificationUpdateDto)
  readAll(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.notifications.markAllRead(user.userId);
  }

  @Patch("notifications/:id/read")
  @ApiEnvelopeResponse(200, NotificationUpdateDto)
  read(@CurrentUser() user: AuthenticatedPrincipal, @Param("id", ParseUUIDPipe) id: string) {
    return this.notifications.markRead(user.userId, id);
  }

  @Post("devices")
  @ApiBody({ type: DeviceTokenDto })
  @ApiEnvelopeResponse(201, RegisteredDeviceDto)
  device(@CurrentUser() user: AuthenticatedPrincipal, @Body() input: DeviceTokenDto) {
    return this.notifications.registerDevice(user.userId, input.token, input.platform);
  }

  @Delete("devices/:id")
  @ApiEnvelopeResponse(200, NotificationUpdateDto)
  deactivate(@CurrentUser() user: AuthenticatedPrincipal, @Param("id", ParseUUIDPipe) id: string) {
    return this.notifications.deactivateDevice(user.userId, id);
  }
}
