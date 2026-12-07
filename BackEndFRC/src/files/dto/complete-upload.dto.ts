import { IsString, MaxLength, MinLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { CreateUploadIntentDto } from "./create-upload-intent.dto";

export class CompleteUploadDto extends CreateUploadIntentDto {
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  @ApiProperty({ type: String, minLength: 10, maxLength: 500 })
  objectKey!: string;
}
