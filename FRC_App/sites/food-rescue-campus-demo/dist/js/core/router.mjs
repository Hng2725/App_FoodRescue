import {HOME_BY_ROLE, ROLES, screenById} from './screens.mjs';

export function routeFor(role, screen, params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  });
  const suffix = query.toString();
  return `#/${encodeURIComponent(role)}/${encodeURIComponent(screen)}${suffix ? `?${suffix}` : ''}`;
}

export function parseRoute(hash, activeRole = 'student') {
  const safeRole = ROLES.includes(activeRole) ? activeRole : 'student';
  const value = String(hash || '').replace(/^#\/?/, '');
  const [path, query = ''] = value.split('?');
  const [requestedRole, requestedScreen] = path.split('/').map(part => decodeURIComponent(part || ''));
  if (requestedRole === 'shared' && screenById('shared', requestedScreen)) {
    return {role: 'shared', screen: requestedScreen, params: Object.fromEntries(new URLSearchParams(query))};
  }
  if (requestedRole !== safeRole || !screenById(safeRole, requestedScreen)) {
    return {role: safeRole, screen: HOME_BY_ROLE[safeRole], params: {}};
  }
  return {role: safeRole, screen: requestedScreen, params: Object.fromEntries(new URLSearchParams(query))};
}
