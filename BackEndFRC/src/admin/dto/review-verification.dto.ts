import { IsEnum, IsOptional, IsString, MaxLength } from "class-validator";
enum Decision { APPROVED = "APPROVED", REJECTED = "REJECTED" }
export class ReviewVerificationDto { @IsEnum(Decision) decision!: "APPROVED" | "REJECTED"; @IsOptional() @IsString() @MaxLength(500) rejectionReason?: string; }
