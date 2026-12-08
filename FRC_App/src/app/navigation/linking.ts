export type AppLink =
  | {screen: 'Verification' | 'ResetPassword' | 'StaffInvitation'; params: {token: string}}
  | {screen: 'OfferDetail'; params: {offerId: string}}
  | {screen: 'Explore'; params: {query?: string; city?: string}};

function queryValue(query: string, name: string): string | undefined {
  try {
    const found = new URLSearchParams(query).getAll(name);
    return found.length === 1 ? found[0].trim() || undefined : undefined;
  } catch {
    return undefined;
  }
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
  if (path === '/offers') return {screen: 'Explore', params: {query: queryValue(query, 'q'), city: queryValue(query, 'city')}};
  return null;
}
