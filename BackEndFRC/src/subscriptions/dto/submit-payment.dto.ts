import { IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from "class-validator";

export class SubmitPaymentDto {
  @IsUUID() planId!: string;
  @IsInt() @Min(0) amountVnd!: number;
  @IsString() @MaxLength(50) provider!: string;
  @IsOptional() @IsString() @MaxLength(120) transactionRef?: string;
  @IsUUID() proofFileId!: string;
}
