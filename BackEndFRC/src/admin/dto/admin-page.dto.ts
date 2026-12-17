import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsUUID, Matches, MaxLength } from "class-validator";
import { CursorPageDto } from "../../common/dto/cursor-page.dto";

export class AdminUsersPageDto extends CursorPageDto {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @IsUUID()
  declare cursor?: string;
}

export class AdminAuditPageDto extends CursorPageDto {
  @ApiPropertyOptional({ type: String, pattern: "^[1-9][0-9]{0,18}$" })
  @Matches(/^[1-9][0-9]{0,18}$/)
  @MaxLength(19)
  declare cursor?: string;
}

export class AdminReportsPageDto extends CursorPageDto {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @IsUUID()
  declare cursor?: string;
}
