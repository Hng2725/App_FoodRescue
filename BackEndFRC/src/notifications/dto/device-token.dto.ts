import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { DevicePlatform } from "../../generated/prisma/enums";

export class DeviceTokenDto {
  @ApiProperty({ minLength: 10, maxLength: 500 })
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  @Matches(/^\S+$/)
  token!: string;

  @ApiProperty({ enum: DevicePlatform })
  @IsEnum(DevicePlatform)
  platform!: DevicePlatform;
}
