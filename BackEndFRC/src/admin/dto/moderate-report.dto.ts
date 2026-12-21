import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
enum ReportDecision { RESOLVED = "RESOLVED", DISMISSED = "DISMISSED" }
export class ModerateReportDto {
  @ApiProperty({ enum: ReportDecision, enumName: "ReportDecision" })
  @IsEnum(ReportDecision)
  decision!: "RESOLVED" | "DISMISSED";

  @ApiProperty({ type: String, maxLength: 1000 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  resolutionNote!: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @IsBoolean()
  hideTarget?: boolean;
}

enum ResourceState { SUSPEND = "SUSPEND", REACTIVATE = "REACTIVATE" }
export class ModerateResourceDto {
  @ApiProperty({ enum: ResourceState })
  @IsEnum(ResourceState)
  action!: "SUSPEND" | "REACTIVATE";

  @ApiPropertyOptional({ type: String, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
