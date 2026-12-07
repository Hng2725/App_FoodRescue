import { apiRequest } from "../../shared/api/api-client";
import { ApiError } from "../../shared/api/http";

export interface PublicOffer {
  id: string;
  title: string;
  description: string | null;
  originalPriceVnd: number;
  rescuePriceVnd: number;
  availableQuantity: number;
  pickupStartAt: string;
  pickupEndAt: string;
  store: { id: string; name: string; city: string; addressLine: string };
  images: Array<{ file: { id: string; originalName: string } }>;
  allergens: Array<{ allergen: { id: string; name: string } }>;
}

interface PublicOffers {
  items: PublicOffer[];
  nextCursor: string | null;
}

export async function listOffers(query: string, cursor: string | null, signal: AbortSignal) {
  const params = new URLSearchParams({ limit: "20" });
  if (query) params.set("query", query);
  if (cursor) params.set("cursor", cursor);
  return (await apiRequest<PublicOffers>(`/offers?${params}`, { signal })).data;
}

export async function getOffer(id: string, signal: AbortSignal) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new ApiError(404);
  const { data } = await apiRequest<PublicOffer | null>(`/offers/${encodeURIComponent(id)}`, { signal });
  if (data === null) throw new ApiError(404);
  return data;
}

export const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
export const pickupTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
