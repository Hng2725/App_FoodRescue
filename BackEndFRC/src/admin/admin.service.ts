import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import { editableSettings, isEditableSettingKey, isEditableSettingValue } from "../common/settings/system-settings";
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
    if (!isEditableSettingKey(key)) throw new AppError("VALIDATION_ERROR", 400, "Setting key is not editable");
    if (!isEditableSettingValue(key, input.value)) {
      const { minimum, maximum } = editableSettings[key];
      throw new AppError("VALIDATION_ERROR", 400, `Setting value must be an integer from ${minimum} to ${maximum}`);
    }
    return this.admin.updateSetting(actor, key, input.value, input.description?.trim());
  }
  private requireReason(input: ReviewVerificationDto) { if (input.decision === "REJECTED" && !input.rejectionReason?.trim()) throw new AppError("VALIDATION_ERROR", 400, "Rejection reason is required"); }
}
