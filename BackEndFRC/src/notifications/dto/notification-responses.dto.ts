import { ApiProperty } from "@nestjs/swagger";
import { DevicePlatform } from "../../generated/prisma/enums";

export class NotificationItemDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() type!: string;
  @ApiProperty() title!: string;
  @ApiProperty() body!: string;
  @ApiProperty({ type: "object", additionalProperties: true, nullable: true })
  data!: Record<string, unknown> | null;
  @ApiProperty({ type: "string", format: "date-time", nullable: true }) readAt!: Date | null;
  @ApiProperty({ type: "string", format: "date-time" }) createdAt!: Date;
}

export class NotificationUnreadCountDto {
  @ApiProperty({ type: "integer", minimum: 0 }) unreadCount!: number;
}

export class NotificationPageDto extends NotificationUnreadCountDto {
  @ApiProperty({ type: [NotificationItemDto] }) items!: NotificationItemDto[];
  @ApiProperty({ type: "string", format: "uuid", nullable: true }) nextCursor!: string | null;
}

export class NotificationUpdateDto {
  @ApiProperty({ type: "integer", minimum: 0 }) count!: number;
}

export class RegisteredDeviceDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ enum: DevicePlatform }) platform!: DevicePlatform;
  @ApiProperty() isActive!: boolean;
}
