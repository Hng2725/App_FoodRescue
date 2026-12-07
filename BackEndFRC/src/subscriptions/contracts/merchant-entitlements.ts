export interface MerchantEntitlements {
  active: boolean;
  subscriptionId: string | null;
  planCode: string | null;
  startsAt: Date | null;
  endsAt: Date | null;
  limits: { branches: number; staff: number; dailyOffers: number };
  usage: { branches: number; staff: number; dailyOffers: number };
}
