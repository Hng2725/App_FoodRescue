import type {CatalogFilters} from '../../features/discovery/discovery-api';

export type AppLink =
  | {screen: 'Verification' | 'ResetPassword' | 'StaffInvitation'; params: {token: string}}
  | {screen: 'OfferDetail'; params: {offerId: string}}
  | {screen: 'Explore'; params: CatalogFilters};

const allergenId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function queryValue(query: string, name: string): string | undefined {
  try {
    const found = new URLSearchParams(query).getAll(name);
    return found.length === 1 ? found[0].trim() || undefined : undefined;
  } catch {
    return undefined;
  }
}

function priceValue(query: string, name: string) {
  const value = queryValue(query, name);
  if (!value || !/^\d{1,9}$/.test(value)) return undefined;
  return Number(value);
}

function catalogFilters(query: string): CatalogFilters {
  const text = queryValue(query, 'q')?.slice(0, 160);
  const city = queryValue(query, 'city')?.slice(0, 100);
  const minPriceVnd = priceValue(query, 'minPriceVnd');
  const maxPriceVnd = priceValue(query, 'maxPriceVnd');
  const allergens = queryValue(query, 'excludeAllergenIds')?.split(',').filter(id => allergenId.test(id)).slice(0, 50);
  return {
    ...(text && {query: text}),
    ...(city && {city}),
    ...(minPriceVnd !== undefined && {minPriceVnd}),
    ...(maxPriceVnd !== undefined && maxPriceVnd >= (minPriceVnd ?? 0) && {maxPriceVnd}),
    ...(allergens?.length && {excludeAllergenIds: [...new Set(allergens)]}),
  };
}

export function catalogShareLink(origin: string, filters: CatalogFilters, offerId?: string) {
  const base = origin.startsWith('https://') ? origin.replace(/\/$/, '') : 'foodrescue://link';
  if (offerId) return base + '/offers/' + encodeURIComponent(offerId);
  const params = new URLSearchParams();
  if (filters.query) params.set('q', filters.query);
  if (filters.city) params.set('city', filters.city);
  if (filters.minPriceVnd !== undefined) params.set('minPriceVnd', String(filters.minPriceVnd));
  if (filters.maxPriceVnd !== undefined) params.set('maxPriceVnd', String(filters.maxPriceVnd));
  if (filters.excludeAllergenIds?.length) params.set('excludeAllergenIds', filters.excludeAllergenIds.join(','));
  return base + '/offers' + (params.toString() ? '?' + params.toString() : '');
}

export function parseAppLink(url: string, trustedOrigin: string, allowDevelopmentScheme = true): AppLink | null {
  const origin = trustedOrigin.replace(/\/$/, '');
  const relative = allowDevelopmentScheme && url.startsWith('foodrescue://link/') ? url.slice('foodrescue://link'.length)
    : allowDevelopmentScheme && url.startsWith('foodrescue://') ? '/' + url.slice('foodrescue://'.length)
      : origin.startsWith('https://') && url.startsWith(origin + '/') ? url.slice(origin.length) : '';
  const separator = relative.indexOf('?');
  const path = separator < 0 ? relative : relative.slice(0, separator);
  const query = separator < 0 ? '' : relative.slice(separator + 1);
  if (path === '/verify-email' || path === '/reset-password') {
    const token = queryValue(query, 'token');
    return token && /^[\w-]{1,512}$/.test(token) ? {screen: path === '/verify-email' ? 'Verification' : 'ResetPassword', params: {token}} : null;
  }
  const invitation = path.match(/^\/staff-invitations\/([\w-]{1,256})$/);
  if (invitation) return {screen: 'StaffInvitation', params: {token: invitation[1]}};
  const offer = path.match(/^\/offers\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i);
  if (offer) return {screen: 'OfferDetail', params: {offerId: offer[1]}};
  if (path === '/offers') return {screen: 'Explore', params: catalogFilters(query)};
  return null;
}
