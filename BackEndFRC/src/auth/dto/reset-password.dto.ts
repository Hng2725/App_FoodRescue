import { IsString, Matches, MaxLength, MinLength } from "class-validator";

export class ResetPasswordDto {
  @IsString()
  @MinLength(32)
  @MaxLength(512)
  token!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/[a-z]/, { message: "newPassword must contain a lowercase letter" })
  @Matches(/[A-Z]/, { message: "newPassword must contain an uppercase letter" })
  @Matches(/\d/, { message: "newPassword must contain a number" })
  newPassword!: string;
}
