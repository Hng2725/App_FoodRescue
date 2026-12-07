import { IsUUID } from "class-validator";

export class SubmitVerificationDto {
  @IsUUID()
  documentFileId!: string;
}
