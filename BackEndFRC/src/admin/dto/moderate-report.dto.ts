import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from "class-validator";
enum ReportDecision { RESOLVED = "RESOLVED", DISMISSED = "DISMISSED" }
export class ModerateReportDto { @IsEnum(ReportDecision) decision!: "RESOLVED" | "DISMISSED"; @IsString() @MaxLength(1000) resolutionNote!: string; @IsOptional() @IsBoolean() hideTarget?: boolean; }

enum ResourceState { SUSPEND = "SUSPEND", REACTIVATE = "REACTIVATE" }
export class ModerateResourceDto { @IsEnum(ResourceState) action!: "SUSPEND" | "REACTIVATE"; @IsOptional() @IsString() @MaxLength(500) reason?: string; }
