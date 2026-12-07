import { IsString, MaxLength, MinLength } from "class-validator";
import { CreateUploadIntentDto } from "./create-upload-intent.dto";

export class CompleteUploadDto extends CreateUploadIntentDto {
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  objectKey!: string;
}
