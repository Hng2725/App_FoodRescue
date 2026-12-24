import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import type { MerchantEntitlements } from "./contracts/merchant-entitlements";
import { SubscriptionRepository } from "./repositories/subscription.repository";

const INACTIVE: MerchantEntitlements = {
  active: false,
  subscriptionId: null,
  planCode: null,
  startsAt: null,
  endsAt: null,
  limits: { branches: 0, staff: 0, dailyOffers: 0 },
  usage: { branches: 0, staff: 0, dailyOffers: 0 },
};

@Injectable()
export class EntitlementService {
  constructor(
    @Inject(SubscriptionRepository)
    private readonly subscriptions: SubscriptionRepository,
  ) {}

  async get(merchantId: string, at = new Date()): Promise<MerchantEntitlements> {
    const snapshot = await this.subscriptions.getEntitlementSnapshot(merchantId, at);
    return snapshot === null ? { ...INACTIVE } : { active: true, ...snapshot };
  }

  assertCanAddStore(merchantId: string, at = new Date()) {
    return this.assertBelow(merchantId, "branches", at);
  }

  async assertCanAddStaff(merchantId: string, at = new Date()) {
    const entitlement = await this.get(merchantId, at);
    if (!entitlement.active) {
      throw new AppError("PLAN_LIMIT_REACHED", 409, "Subscription plan limit reached", entitlement);
    }
    return entitlement;
  }

  assertCanPublishOffer(merchantId: string, at = new Date()) {
    return this.assertBelow(merchantId, "dailyOffers", at);
  }

  private async assertBelow(
    merchantId: string,
    key: "branches" | "staff" | "dailyOffers",
    at: Date,
  ): Promise<MerchantEntitlements> {
    const entitlement = await this.get(merchantId, at);
    if (!entitlement.active || entitlement.usage[key] >= entitlement.limits[key]) {
      throw new AppError("PLAN_LIMIT_REACHED", 409, "Subscription plan limit reached", entitlement);
    }
    return entitlement;
  }
}
