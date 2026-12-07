import { ApiProperty } from "@nestjs/swagger";
import { AccountStatus, GlobalRole } from "../../generated/prisma/enums";
import type { PublicAuthUser } from "../contracts/auth-session";

export class AuthUserDto implements PublicAuthUser {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String, format: "email" }) email!: string;
  @ApiProperty({ type: String }) displayName!: string;
  @ApiProperty({ enum: AccountStatus, enumName: "AccountStatus" }) status!: AccountStatus;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) emailVerifiedAt!: Date | null;
  @ApiProperty({ enum: GlobalRole, enumName: "GlobalRole", isArray: true }) roles!: GlobalRole[];
}

export class AuthUserResponseDto {
  @ApiProperty({ type: AuthUserDto }) user!: AuthUserDto;
}

export class WebSessionDto extends AuthUserResponseDto {
  @ApiProperty({ type: String }) accessToken!: string;
  @ApiProperty({ type: Number }) accessExpiresInSeconds!: number;
}

export class LoggedOutDto {
  @ApiProperty({ type: Boolean, enum: [true] }) loggedOut!: true;
}

export class VerifiedEmailDto {
  @ApiProperty({ type: Boolean, enum: [true] }) verified!: true;
}

export class PasswordResetAcceptedDto {
  @ApiProperty({ type: Boolean, enum: [true] }) accepted!: true;
}

export class PasswordResetDto {
  @ApiProperty({ type: Boolean, enum: [true] }) reset!: true;
}
