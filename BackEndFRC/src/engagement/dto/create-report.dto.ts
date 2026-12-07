import { IsOptional, IsString, IsUUID, MaxLength } from "class-validator";

export class CreateReportDto {
  @IsOptional() @IsUUID() reportedUserId?: string;
  @IsOptional() @IsUUID() storeId?: string;
  @IsOptional() @IsUUID() offerId?: string;
  @IsOptional() @IsUUID() orderId?: string;
  @IsOptional() @IsUUID() reviewId?: string;
  @IsString() @MaxLength(80) category!: string;
  @IsString() @MaxLength(2000) description!: string;
}
