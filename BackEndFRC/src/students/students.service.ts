import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import { FileRepository } from "../files/repositories/file.repository";
import type { SubmitVerificationDto } from "./dto/submit-verification.dto";
import type { UpdateStudentProfileDto } from "./dto/update-student-profile.dto";
import { StudentRepository } from "./repositories/student.repository";

@Injectable()
export class StudentsService {
  constructor(
    @Inject(StudentRepository) private readonly students: StudentRepository,
    @Inject(FileRepository) private readonly files: FileRepository,
  ) {}

  async getMe(userId: string) {
    const profile = await this.students.getProfile(userId);
    if (profile === null) throw this.notFound();
    return { profile };
  }

  async updateMe(userId: string, input: UpdateStudentProfileDto) {
    return { profile: await this.students.updateProfile(userId, input) };
  }

  async submitVerification(userId: string, input: SubmitVerificationDto) {
    const file = await this.files.findById(input.documentFileId);
    if (
      file === null ||
      file.category !== "STUDENT_DOCUMENT" ||
      file.visibility !== "PRIVATE" ||
      !file.objectKey.startsWith(`users/${userId}/student-document/`)
    ) {
      throw this.notFound();
    }
    if (await this.students.hasPendingVerification(userId)) {
      throw new AppError(
        "VERIFICATION_ALREADY_PENDING",
        HttpStatus.CONFLICT,
        "A verification request is already pending",
      );
    }
    return this.students.submitVerification(userId, input.documentFileId);
  }

  async listVerifications(userId: string) {
    return { items: await this.students.listVerifications(userId) };
  }

  getImpact(userId: string) {
    return this.students.getImpact(userId);
  }

  private notFound(): AppError {
    return new AppError("NOT_FOUND", HttpStatus.NOT_FOUND, "Resource not found");
  }
}
