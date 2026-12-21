import { ApiProperty } from "@nestjs/swagger";
import { editableSettingKeys, type EditableSettingKey } from "../../common/settings/system-settings";
import { AccountStatus, GlobalRole, ReportStatus } from "../../generated/prisma/enums";

export class AdminDashboardDto {
  @ApiProperty({ type: Number }) users!: number;
  @ApiProperty({ type: Number }) merchants!: number;
  @ApiProperty({ type: Number }) stores!: number;
  @ApiProperty({ type: Number }) orders!: number;
  @ApiProperty({ type: Number }) openReports!: number;
}

class AdminUserRoleDto {
  @ApiProperty({ type: String, format: "uuid" }) userId!: string;
  @ApiProperty({ enum: GlobalRole, enumName: "GlobalRole" }) role!: GlobalRole;
  @ApiProperty({ type: String, format: "date-time" }) assignedAt!: Date;
}

export class AdminUserDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String, format: "email" }) email!: string;
  @ApiProperty({ type: String }) displayName!: string;
  @ApiProperty({ enum: AccountStatus, enumName: "AccountStatus" }) status!: AccountStatus;
  @ApiProperty({ type: AdminUserRoleDto, isArray: true }) roles!: AdminUserRoleDto[];
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
}

export class AdminUsersDto {
  @ApiProperty({ type: AdminUserDto, isArray: true }) items!: AdminUserDto[];
  @ApiProperty({ type: String, format: "uuid", nullable: true }) nextCursor!: string | null;
}

export class AdminSettingDto {
  @ApiProperty({ enum: editableSettingKeys, enumName: "EditableSettingKey" }) key!: EditableSettingKey;
  @ApiProperty({ type: Number }) value!: number;
  @ApiProperty({ type: Number }) minimum!: number;
  @ApiProperty({ type: Number }) maximum!: number;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) updatedAt!: Date | null;
}

export class AdminSettingsDto {
  @ApiProperty({ type: AdminSettingDto, isArray: true }) items!: AdminSettingDto[];
}

class AdminAuditLogDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) actorUserId!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) merchantId!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) storeId!: string | null;
  @ApiProperty({ type: String }) action!: string;
  @ApiProperty({ type: String }) entityType!: string;
  @ApiProperty({ type: String, nullable: true }) entityId!: string | null;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
  @ApiProperty({ nullable: true, oneOf: [{ type: "object", additionalProperties: true }, { type: "array", items: {} }, { type: "string" }, { type: "number" }, { type: "boolean" }] }) before!: unknown;
  @ApiProperty({ nullable: true, oneOf: [{ type: "object", additionalProperties: true }, { type: "array", items: {} }, { type: "string" }, { type: "number" }, { type: "boolean" }] }) after!: unknown;
}

export class AdminAuditLogsDto {
  @ApiProperty({ type: AdminAuditLogDto, isArray: true }) items!: AdminAuditLogDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

export class AdminReportDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String, format: "uuid" }) reporterId!: string;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) reportedUserId!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) storeId!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) offerId!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) orderId!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) reviewId!: string | null;
  @ApiProperty({ type: String }) category!: string;
  @ApiProperty({ type: String }) description!: string;
  @ApiProperty({ enum: ReportStatus, enumName: "ReportStatus" }) status!: ReportStatus;
  @ApiProperty({ type: String, nullable: true }) resolutionNote!: string | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) resolvedAt!: Date | null;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
  @ApiProperty({ type: String, format: "date-time" }) updatedAt!: Date;
}

export class AdminReportsDto {
  @ApiProperty({ type: AdminReportDto, isArray: true }) items!: AdminReportDto[];
  @ApiProperty({ type: String, format: "uuid", nullable: true }) nextCursor!: string | null;
}
