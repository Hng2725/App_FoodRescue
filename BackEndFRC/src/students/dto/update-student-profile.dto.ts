import { IsOptional, IsString, MaxLength } from "class-validator";

export class UpdateStudentProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  studentCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  university?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  faculty?: string;
}
