import { ApiProperty } from "@nestjs/swagger";
import { IsInt, Max, Min } from "class-validator";
import { MAX_BUYER_CANCELLATION_CUTOFF_MINUTES } from "../../common/settings/buyer-cancellation";

export class UpdateStoreCancellationPolicyDto {
  @ApiProperty({ type: "integer", minimum: 0, maximum: MAX_BUYER_CANCELLATION_CUTOFF_MINUTES })
  @IsInt()
  @Min(0)
  @Max(MAX_BUYER_CANCELLATION_CUTOFF_MINUTES)
  cutoffMinutes!: number;
}

export class StoreCancellationPolicyDto {
  @ApiProperty({ format: "uuid" }) storeId!: string;
  @ApiProperty() storeName!: string;
  @ApiProperty() merchantName!: string;
  @ApiProperty({ type: "integer", minimum: 0, maximum: MAX_BUYER_CANCELLATION_CUTOFF_MINUTES })
  cutoffMinutes!: number;
}

export class StoreCancellationPoliciesDto {
  @ApiProperty({ type: [StoreCancellationPolicyDto] })
  items!: StoreCancellationPolicyDto[];
}
