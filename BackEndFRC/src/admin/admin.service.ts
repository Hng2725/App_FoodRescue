import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import type { ModerateReportDto, ModerateResourceDto } from "./dto/moderate-report.dto";
import type { ReviewVerificationDto } from "./dto/review-verification.dto";
import type { UpdateSystemSettingDto, UpsertPlanDto } from "./dto/update-system-setting.dto";
import { AdminRepository } from "./repositories/admin.repository";

@Injectable()
export class AdminService {
  constructor(@Inject(AdminRepository) private readonly admin: AdminRepository) {}
  async reviewStudentVerification(actor: string, id: string, input: ReviewVerificationDto) { this.requireReason(input); return this.admin.reviewStudent(actor, id, input.decision, input.rejectionReason?.trim()); }
  async reviewStoreVerification(actor: string, id: string, input: ReviewVerificationDto) { this.requireReason(input); return this.admin.reviewStore(actor, id, input.decision, input.rejectionReason?.trim()); }
  moderateReport(actor: string, id: string, input: ModerateReportDto) { if (!input.resolutionNote.trim()) throw new AppError("VALIDATION_ERROR", 400, "Resolution note is required"); return this.admin.moderateReport(actor, id, input.decision, input.resolutionNote.trim(), input.hideTarget === true); }
  moderateUser(actor: string, id: string, input: ModerateResourceDto) { return this.admin.moderateUser(actor, id, input.action === "SUSPEND", input.reason?.trim()); }
  moderateStore(actor: string, id: string, input: ModerateResourceDto) { return this.admin.moderateStore(actor, id, input.action === "SUSPEND", input.reason?.trim()); }
  moderateOffer(actor: string, id: string, input: ModerateResourceDto) { return this.admin.moderateOffer(actor, id, input.action === "SUSPEND", input.reason?.trim()); }
  createPlan(actor: string, input: UpsertPlanDto) { return this.admin.createPlan(actor, input); }
  async updateSetting(actor: string, key: string, input: UpdateSystemSettingDto) {
    if (key === "order.cancellation_cutoff_minutes" && (!Number.isInteger(input.value) || (input.value as number) < 0 || (input.value as number) > 1440)) throw new AppError("VALIDATION_ERROR", 400, "Cancellation cutoff must be an integer from 0 to 1440");
    if (key === "private_file.retention_days" && (!Number.isInteger(input.value) || (input.value as number) < 1 || (input.value as number) > 3650)) throw new AppError("VALIDATION_ERROR", 400, "Retention days must be an integer from 1 to 3650");
    if (!["order.cancellation_cutoff_minutes", "private_file.retention_days"].includes(key)) throw new AppError("VALIDATION_ERROR", 400, "Setting key is not editable");
    return this.admin.updateSetting(actor, key, input.value, input.description?.trim());
  }
  private requireReason(input: ReviewVerificationDto) { if (input.decision === "REJECTED" && !input.rejectionReason?.trim()) throw new AppError("VALIDATION_ERROR", 400, "Rejection reason is required"); }
}
