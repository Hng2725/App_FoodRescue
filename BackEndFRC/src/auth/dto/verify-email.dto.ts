import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";

export class VerifyEmailDto {
  @IsString()
  @MinLength(32)
  @MaxLength(512)
  @ApiProperty({ type: String, minLength: 32, maxLength: 512 })
  token!: string;
}
