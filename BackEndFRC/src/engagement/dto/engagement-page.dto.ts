import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsUUID } from "class-validator";
import { CursorPageDto } from "../../common/dto/cursor-page.dto";

export class EngagementPageDto extends CursorPageDto {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @IsUUID()
  declare cursor?: string;
}
