import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsEnum, IsOptional, IsUUID, Matches, MaxLength } from "class-validator";
import { CursorPageDto } from "../../common/dto/cursor-page.dto";
import { OfferStatus } from "../../generated/prisma/enums";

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

export class AdminOffersPageDto extends CursorPageDto {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @IsUUID()
  declare cursor?: string;

  @ApiPropertyOptional({ enum: OfferStatus })
  @IsOptional()
  @IsEnum(OfferStatus)
  status?: OfferStatus;

  @ApiPropertyOptional({ type: String, format: "uuid" })
  @IsOptional()
  @IsUUID()
  storeId?: string;
}
