import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { AccessPolicyService } from "../access/access-policy.service";
import { AppError } from "../common/errors/app-error";
import type { CreateMerchantDto } from "./dto/create-merchant.dto";
import type { BusinessHourDto, CreateStoreDto } from "./dto/create-store.dto";
import { MerchantRepository } from "./repositories/merchant.repository";
import { EntitlementService } from "../subscriptions/entitlement.service";

@Injectable()
export class MerchantsService {
  constructor(
    @Inject(MerchantRepository) private readonly merchants: MerchantRepository,
    @Inject(AccessPolicyService) private readonly policy: AccessPolicyService,
    @Inject(EntitlementService) private readonly entitlements: EntitlementService,
  ) {}

  async listMyMerchants(userId: string) {
    return { items: await this.merchants.listUserMerchants(userId) };
  }

  createMerchant(ownerId: string, input: CreateMerchantDto) {
    return this.merchants.createMerchantWithOwner(ownerId, {
      ...input,
      legalName: input.legalName.trim(),
      displayName: input.displayName.trim(),
      contactEmail: input.contactEmail.trim().toLowerCase(),
    });
  }

  async createStore(userId: string, merchantId: string, input: CreateStoreDto) {
    this.validateHours(input.businessHours);
    await this.policy.requireMerchantAccess(userId, merchantId, "OWNER");
    await this.entitlements.assertCanAddStore(merchantId);
    return this.merchants.createStore(merchantId, input);
  }

  async updateStore(userId: string, storeId: string, input: Partial<CreateStoreDto>) {
    if (input.businessHours !== undefined) this.validateHours(input.businessHours);
    await this.policy.requireStoreAccess(userId, storeId, "MANAGER");
    return this.merchants.updateStore(storeId, input);
  }

  async listStores(userId: string, merchantId: string) {
    const access = await this.policy.requireMerchantAccess(userId, merchantId);
    const assignedStoreIds =
      access.kind === "MEMBERSHIP" && access.role !== "OWNER"
        ? await this.merchants.listAssignedStoreIds(access.membershipId)
        : undefined;
    return { items: await this.merchants.listStores(merchantId, assignedStoreIds) };
  }

  async submitMerchantVerification(userId: string, merchantId: string) {
    await this.policy.requireMerchantAccess(userId, merchantId, "OWNER");
    return this.merchants.submitMerchantVerification(merchantId);
  }

  async submitStoreVerification(userId: string, storeId: string) {
    await this.policy.requireStoreAccess(userId, storeId, "MANAGER");
    return this.merchants.submitStoreVerification(storeId);
  }

  private validateHours(hours: BusinessHourDto[]): void {
    const days = new Set<number>();
    for (const hour of hours) {
      if (days.has(hour.dayOfWeek)) throw this.validationError();
      days.add(hour.dayOfWeek);
      if (
        !hour.isClosed &&
        (!hour.opensAt || !hour.closesAt || hour.opensAt >= hour.closesAt)
      ) {
        throw this.validationError();
      }
    }
  }

  private validationError(): AppError {
    return new AppError(
      "VALIDATION_ERROR",
      HttpStatus.BAD_REQUEST,
      "Store business hours are invalid",
    );
  }
}
