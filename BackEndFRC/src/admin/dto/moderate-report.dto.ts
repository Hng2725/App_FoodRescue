import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
enum ReportDecision { RESOLVED = "RESOLVED", DISMISSED = "DISMISSED" }
export class ModerateReportDto { @IsEnum(ReportDecision) decision!: "RESOLVED" | "DISMISSED"; @IsString() @MaxLength(1000) resolutionNote!: string; @IsOptional() @IsBoolean() hideTarget?: boolean; }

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
