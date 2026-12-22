export const DEFAULT_BUYER_CANCELLATION_CUTOFF_MINUTES = 30;
export const MAX_BUYER_CANCELLATION_CUTOFF_MINUTES = 1440;

export function buyerCancellationDeadline(pickupStartAt: Date, cutoffMinutes: number | null | undefined): Date {
  return new Date(pickupStartAt.getTime() - (cutoffMinutes ?? DEFAULT_BUYER_CANCELLATION_CUTOFF_MINUTES) * 60_000);
}
