import { IsEnum, IsOptional, IsString, MaxLength } from "class-validator";

enum PaymentDecision {
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}

export class ReviewPaymentDto {
  @IsEnum(PaymentDecision) decision!: "APPROVED" | "REJECTED";
  @IsOptional() @IsString() @MaxLength(500) rejectionReason?: string;
}
