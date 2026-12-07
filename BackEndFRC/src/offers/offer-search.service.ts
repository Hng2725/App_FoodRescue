import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client";
import type { SearchOffersDto } from "./dto/search-offers.dto";
import { OfferRepository } from "./repositories/offer.repository";

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const toRad = (value: number) => value * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

@Injectable()
export class OfferSearchService {
  constructor(@Inject(OfferRepository) private readonly offers: OfferRepository) {}

  async search(query: SearchOffersDto) {
    const where: Prisma.OfferWhereInput = {};
    if (query.query !== undefined) where.OR = [{ title: { contains: query.query, mode: "insensitive" } }, { description: { contains: query.query, mode: "insensitive" } }];
    if (query.minPriceVnd !== undefined || query.maxPriceVnd !== undefined) where.rescuePriceVnd = { gte: query.minPriceVnd, lte: query.maxPriceVnd };
    if (query.city !== undefined) where.store = { city: { equals: query.city, mode: "insensitive" } };
    if (query.excludeAllergenIds?.length) where.allergens = { none: { allergenId: { in: query.excludeAllergenIds } } };
    const candidates = await this.offers.listPublic(new Date(), where, 500);
    const located = candidates.map((offer) => {
      const lat = offer.store.latitude === null ? null : Number(offer.store.latitude);
      const lng = offer.store.longitude === null ? null : Number(offer.store.longitude);
      const distance = query.latitude !== undefined && query.longitude !== undefined && lat !== null && lng !== null ? distanceKm(query.latitude, query.longitude, lat, lng) : null;
      return { ...offer, store: { ...offer.store, latitude: lat, longitude: lng }, distanceKm: distance };
    }).filter((offer) => query.radiusKm === undefined || (offer.distanceKm !== null && offer.distanceKm <= query.radiusKm));
    if (query.latitude !== undefined && query.longitude !== undefined) located.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) || a.pickupStartAt.getTime() - b.pickupStartAt.getTime() || a.id.localeCompare(b.id));
    const start = query.cursor === undefined ? 0 : Math.max(0, located.findIndex(({ id }) => id === query.cursor) + 1);
    const items = located.slice(start, start + query.limit);
    return { items, nextCursor: start + query.limit < located.length ? items.at(-1)?.id ?? null : null };
  }
}
