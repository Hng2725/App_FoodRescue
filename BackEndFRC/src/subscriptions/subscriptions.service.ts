import { Inject, Injectable } from "@nestjs/common";
import { AccessPolicyService } from "../access/access-policy.service";
import { AppError } from "../common/errors/app-error";
import { FileRepository } from "../files/repositories/file.repository";
import type { SubmitPaymentDto } from "./dto/submit-payment.dto";
import type { ReviewPaymentDto } from "./dto/review-payment.dto";
import { EntitlementService } from "./entitlement.service";
import { SubscriptionRepository } from "./repositories/subscription.repository";

@Injectable()
export class SubscriptionsService {
  constructor(
    @Inject(SubscriptionRepository) private readonly subscriptions: SubscriptionRepository,
    @Inject(EntitlementService) private readonly entitlements: EntitlementService,
    @Inject(AccessPolicyService) private readonly policy: AccessPolicyService,
    @Inject(FileRepository) private readonly files: FileRepository,
  ) {}

  async listPlans() {
    return { items: await this.subscriptions.listPlans() };
  }

  async getMerchantSubscription(userId: string, merchantId: string) {
    await this.policy.requireMerchantAccess(userId, merchantId, "OWNER");
    return this.entitlements.get(merchantId, new Date());
  }

  async listMerchantPayments(userId: string, merchantId: string) {
    await this.policy.requireMerchantAccess(userId, merchantId, "OWNER");
    return { items: await this.subscriptions.listMerchantPayments(merchantId) };
  }

  async submitPayment(userId: string, merchantId: string, input: SubmitPaymentDto) {
    await this.policy.requireMerchantAccess(userId, merchantId, "OWNER");
    const [plan, file] = await Promise.all([
      this.subscriptions.getPlan(input.planId),
      this.files.findById(input.proofFileId),
    ]);
    if (plan === null || !plan.isActive) {
      throw new AppError("PLAN_NOT_AVAILABLE", 400, "Subscription plan is not available");
    }
    if (input.amountVnd !== plan.priceVnd) {
      throw new AppError("VALIDATION_ERROR", 400, "Payment amount must match the selected plan");
    }
    if (
      file === null ||
      file.category !== "PAYMENT_PROOF" ||
      file.visibility !== "PRIVATE" ||
      !file.objectKey.startsWith(`users/${userId}/payment-proof/`)
    ) {
      throw new AppError("NOT_FOUND", 404, "Resource not found");
    }
    try {
      return await this.subscriptions.createPayment({
        merchantId,
        planId: plan.id,
        amountVnd: input.amountVnd,
        provider: input.provider,
        transactionRef: input.transactionRef,
        proofFileId: file.id,
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        throw new AppError(
          "PAYMENT_TRANSACTION_DUPLICATE",
          409,
          "Payment transaction reference already exists",
        );
      }
      throw error;
    }
  }

  async reviewPayment(
    adminId: string,
    paymentId: string,
    input: ReviewPaymentDto,
  ) {
    if (input.decision === "REJECTED" && !input.rejectionReason?.trim()) {
      throw new AppError("VALIDATION_ERROR", 400, "Rejection reason is required");
    }
    return this.subscriptions.reviewPayment({
      paymentId,
      reviewerId: adminId,
      decision: input.decision,
      rejectionReason: input.rejectionReason?.trim(),
      now: new Date(),
    });
  }

  async listPendingPayments() {
    return { items: await this.subscriptions.listPendingPayments() };
  }
}
