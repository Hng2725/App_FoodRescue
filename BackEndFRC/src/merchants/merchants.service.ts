import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { AccessPolicyService } from "../access/access-policy.service";
import { AppError } from "../common/errors/app-error";
import { DEFAULT_BUYER_CANCELLATION_CUTOFF_MINUTES } from "../common/settings/buyer-cancellation";
import type { CreateMerchantDto } from "./dto/create-merchant.dto";
import type { BusinessHourDto, CreateStoreDto } from "./dto/create-store.dto";
import type { StoreCancellationPoliciesDto, StoreCancellationPolicyDto } from "./dto/store-cancellation-policy.dto";
import { MerchantRepository, type StoreCancellationPolicyRow } from "./repositories/merchant.repository";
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

  async listCancellationPolicies(userId: string): Promise<StoreCancellationPoliciesDto> {
    await this.requireActiveOwner(userId);
    const stores = await this.merchants.listOwnedStoreCancellationPolicies(userId);
    return { items: stores.map(toCancellationPolicy) };
  }

  async updateCancellationPolicy(userId: string, storeId: string, cutoffMinutes: number): Promise<StoreCancellationPolicyDto> {
    const store = await this.merchants.updateOwnedStoreCancellationPolicy(userId, storeId, cutoffMinutes);
    if (!store) {
      await this.requireActiveOwner(userId);
      throw new AppError("NOT_FOUND", HttpStatus.NOT_FOUND, "Resource not found");
    }
    return toCancellationPolicy(store);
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

  private async requireActiveOwner(userId: string): Promise<void> {
    if (!await this.merchants.hasActiveOwnerMembership(userId)) {
      throw new AppError("FORBIDDEN", HttpStatus.FORBIDDEN, "This action requires an active store owner membership");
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

function toCancellationPolicy(store: StoreCancellationPolicyRow): StoreCancellationPolicyDto {
  return {
    storeId: store.id,
    storeName: store.name,
    merchantName: store.merchant.displayName,
    cutoffMinutes: store.buyerCancellationCutoffMinutes ?? DEFAULT_BUYER_CANCELLATION_CUTOFF_MINUTES,
  };
}
