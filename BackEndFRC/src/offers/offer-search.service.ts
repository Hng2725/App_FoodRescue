import { Inject, Injectable } from "@nestjs/common";
import { isUUID } from "class-validator";
import { AppError } from "../common/errors/app-error";
import type { Prisma } from "../generated/prisma/client";
import type { SearchOffersDto } from "./dto/search-offers.dto";
import { OfferRepository } from "./repositories/offer.repository";

interface NearbyCursor {
  distance: number | null;
  pickupTime: number;
  id: string;
}

function decodeNearbyCursor(cursor: string): NearbyCursor {
  try {
    if (!/^[\w-]{1,180}$/.test(cursor)) throw new Error();
    const candidate = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as Partial<NearbyCursor> | null;
    if (candidate && (candidate.distance === null || (typeof candidate.distance === "number" && candidate.distance >= 0 && Number.isFinite(candidate.distance)))
      && typeof candidate.pickupTime === "number" && Number.isFinite(candidate.pickupTime)
      && typeof candidate.id === "string" && isUUID(candidate.id)) return candidate as NearbyCursor;
  } catch {
    // Treat malformed cursors like other invalid search parameters.
  }
  throw new AppError("VALIDATION_ERROR", 400, "Invalid nearby cursor");
}

function compareNearby(left: NearbyCursor, right: NearbyCursor) {
  return (left.distance ?? Infinity) - (right.distance ?? Infinity)
    || left.pickupTime - right.pickupTime || left.id.localeCompare(right.id);
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const toRad = (value: number) => value * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

@Injectable()
export class OfferSearchService {
  constructor(@Inject(OfferRepository) private readonly offers: OfferRepository) {}

  async search(query: SearchOffersDto) {
    const {latitude, longitude, radiusKm, maxPriceVnd, minPriceVnd, cursor, limit} = query;
    if ((latitude === undefined) !== (longitude === undefined) || (radiusKm !== undefined && latitude === undefined)) {
      throw new AppError("VALIDATION_ERROR", 400, "Latitude and longitude are required together for nearby search");
    }
    if (minPriceVnd !== undefined && maxPriceVnd !== undefined && minPriceVnd > maxPriceVnd) {
      throw new AppError("VALIDATION_ERROR", 400, "Minimum price must not exceed maximum price");
    }
    const where: Prisma.OfferWhereInput = {};
    if (query.query !== undefined) where.OR = [{ title: { contains: query.query, mode: "insensitive" } }, { description: { contains: query.query, mode: "insensitive" } }];
    if (query.minPriceVnd !== undefined || query.maxPriceVnd !== undefined) where.rescuePriceVnd = { gte: query.minPriceVnd, lte: query.maxPriceVnd };
    if (query.city !== undefined) where.store = { city: { equals: query.city, mode: "insensitive" } };
    if (query.storeId !== undefined) where.storeId = query.storeId;
    if (query.excludeAllergenIds?.length) where.allergens = { none: { allergenId: { in: query.excludeAllergenIds } } };
    if (latitude === undefined || longitude === undefined) {
      if (cursor !== undefined && !isUUID(cursor)) throw new AppError("VALIDATION_ERROR", 400, "Invalid cursor");
      const rows = await this.offers.listPublic(new Date(), where, limit + 1, cursor);
      const items = rows.slice(0, limit).map(offer => ({ ...offer, distanceKm: null }));
      return { items, nextCursor: rows.length > limit ? items.at(-1)!.id : null };
    }
    if (radiusKm !== undefined) {
      const latitudeRange = radiusKm / 110;
      where.AND = [{ store: { latitude: { gte: latitude - latitudeRange, lte: latitude + latitudeRange } } }];
    }
    const candidates = await this.offers.listPublic(new Date(), where);
    const located = candidates.map((offer) => {
      const lat = offer.store.latitude === null ? null : Number(offer.store.latitude);
      const lng = offer.store.longitude === null ? null : Number(offer.store.longitude);
      const distance = lat !== null && lng !== null ? distanceKm(latitude, longitude, lat, lng) : null;
      return { ...offer, store: { ...offer.store, latitude: lat, longitude: lng }, distanceKm: distance };
    }).filter((offer) => query.radiusKm === undefined || (offer.distanceKm !== null && offer.distanceKm <= query.radiusKm));
    const locatedKey = (offer: typeof located[number]): NearbyCursor => ({
      distance: offer.distanceKm, pickupTime: offer.pickupStartAt.getTime(), id: offer.id,
    });
    let pivot: NearbyCursor | undefined;
    if (cursor !== undefined) {
      if (isUUID(cursor)) {
        const previous = located.find(({ id }) => id === cursor);
        if (!previous) return { items: [], nextCursor: null };
        pivot = locatedKey(previous);
      } else {
        pivot = decodeNearbyCursor(cursor);
      }
    }
    const remaining = (pivot ? located.filter(offer => compareNearby(locatedKey(offer), pivot) > 0) : located)
      .sort((a, b) => compareNearby(locatedKey(a), locatedKey(b)));
    const items = remaining.slice(0, limit);
    const nextCursor = remaining.length > limit
      ? Buffer.from(JSON.stringify(locatedKey(items.at(-1)!))).toString("base64url") : null;
    return { items, nextCursor };
  }
}
