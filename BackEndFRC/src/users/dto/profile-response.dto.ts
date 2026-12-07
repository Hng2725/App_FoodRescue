import { ApiProperty } from "@nestjs/swagger";
import { AuthUserDto } from "../../auth/dto/auth-responses.dto";

export class ProfileDto extends AuthUserDto {
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) avatarFileId!: string | null;
}

export class ProfileResponseDto {
  @ApiProperty({ type: ProfileDto }) user!: ProfileDto;
}
