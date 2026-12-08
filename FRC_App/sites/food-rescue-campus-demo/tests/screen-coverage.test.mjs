import test from 'node:test';
import assert from 'node:assert/strict';
import {ROLES, SCREEN_REGISTRY, screensForRole} from '../dist/js/core/screens.mjs';

const expected = {
  shared: ['splash', 'welcome', 'role-select', 'sign-in', 'student-register', 'store-register', 'forgot-password', 'reset-confirmation', 'notifications', 'profile', 'profile-edit', 'change-password', 'permissions', 'location-fallback', 'system-states'],
  student: ['student-verification', 'student-home', 'student-search', 'student-filters', 'student-map', 'student-store-detail', 'student-offer-detail', 'student-checkout', 'student-reservation-success', 'student-orders', 'student-order-detail', 'student-rating', 'student-report'],
  store: ['store-verification', 'store-subscription', 'store-payment-proof', 'store-dashboard', 'store-offers', 'store-offer-form', 'store-offer-preview', 'store-orders', 'store-order-detail', 'store-history', 'store-notifications', 'store-more'],
  admin: ['admin-dashboard', 'admin-approvals', 'admin-student-review', 'admin-store-review', 'admin-subscription-review', 'admin-users', 'admin-user-detail', 'admin-reports', 'admin-report-detail', 'admin-moderation', 'admin-audit', 'admin-more'],
};

test('registry covers every planned shared and role screen', () => {
  assert.deepEqual(ROLES, ['student', 'store', 'admin']);
  for (const [role, ids] of Object.entries(expected)) {
    assert.deepEqual(screensForRole(role).map(screen => screen.id), ids);
  }
});

test('every screen has a unique identity and render contract', () => {
  const identities = SCREEN_REGISTRY.map(screen => `${screen.role}:${screen.id}`);
  assert.equal(new Set(identities).size, identities.length);
  for (const screen of SCREEN_REGISTRY) {
    assert.equal(typeof screen.title, 'string');
    assert.ok(screen.title.length > 0);
    assert.equal(typeof screen.nav, 'string');
    assert.equal(typeof screen.renderKey, 'string');
  }
});
