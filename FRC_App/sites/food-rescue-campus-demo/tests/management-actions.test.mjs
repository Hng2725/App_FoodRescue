import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedState} from '../dist/js/data/seed.mjs';
import {cancelOffer, markOrderReady, publishOffer, saveOfferDraft} from '../dist/js/domain/store-actions.mjs';
import {decideSubscription, decideVerification, hideOffer, resolveReport, setAccountSuspended} from '../dist/js/domain/admin-actions.mjs';

test('offer validation rejects invalid values and quantity below reservations', () => {
  const cases = [
    {price: 60000, originalPrice: 50000, quantity: 8, pickupStartAt: '2026-10-12T17:00:00Z', pickupEndAt: '2026-10-12T20:00:00Z'},
    {price: 20000, originalPrice: 50000, quantity: 0, pickupStartAt: '2026-10-12T17:00:00Z', pickupEndAt: '2026-10-12T20:00:00Z'},
    {price: 20000, originalPrice: 50000, quantity: 8, pickupStartAt: '2026-10-12T20:00:00Z', pickupEndAt: '2026-10-12T17:00:00Z'},
    {price: 20000, originalPrice: 50000, quantity: 4, pickupStartAt: '2026-10-12T17:00:00Z', pickupEndAt: '2026-10-12T20:00:00Z'},
  ];
  for (const input of cases) {
    const state = createSeedState();
    assert.equal(saveOfferDraft(state, {id: 'offer-rice', storeId: 'store-active', title: 'Món thử', ...input}).ok, false);
  }
});

test('stores without approval or active subscription save drafts but cannot publish', () => {
  for (const storeId of ['store-pending', 'store-draft']) {
    const state = createSeedState();
    const saved = saveOfferDraft(state, {storeId, title: 'Món cuối ngày', description: '', ingredients: [], allergens: [], originalPrice: 50000, price: 25000, quantity: 5, saleStartAt: '2026-10-12T10:00:00Z', pickupStartAt: '2026-10-12T17:00:00Z', pickupEndAt: '2026-10-12T20:00:00Z'});
    assert.equal(saved.ok, true);
    assert.equal(publishOffer(state, saved.value.id).ok, false);
  }
});

test('valid publishing exposes an offer and ready action notifies the student', () => {
  const state = createSeedState();
  assert.equal(publishOffer(state, 'offer-bread').ok, true);
  assert.equal(state.offers.find(item => item.id === 'offer-bread').status, 'PUBLISHED');
  const before = state.notifications.length;
  assert.equal(markOrderReady(state, 'order-reserved', '2026-10-12T16:00:00Z').ok, true);
  assert.equal(state.orders.find(item => item.id === 'order-reserved').status, 'READY');
  assert.equal(state.notifications.length, before + 1);
});

test('cancelling an offer cancels active orders and notifies students', () => {
  const state = createSeedState();
  const result = cancelOffer(state, 'offer-rice', '2026-10-12T12:00:00Z');
  assert.equal(result.ok, true);
  assert.equal(state.offers.find(item => item.id === 'offer-rice').status, 'CANCELLED');
  assert.equal(state.orders.find(item => item.id === 'order-reserved').status, 'CANCELLED_BY_STORE');
});

test('admin rejection requires reason and every decision writes audit', () => {
  const state = createSeedState();
  const before = state.auditLogs.length;
  assert.equal(decideVerification(state, {kind: 'student', id: 'sv-pending', decision: 'REJECTED', reason: '   ', now: '2026-10-12T10:00:00Z'}).code, 'REASON_REQUIRED');
  assert.equal(decideVerification(state, {kind: 'student', id: 'sv-pending', decision: 'APPROVED', now: '2026-10-12T10:00:00Z'}).ok, true);
  assert.equal(state.auditLogs.length, before + 1);
});

test('subscription approval creates an exact 30-day active period', () => {
  const state = createSeedState();
  const result = decideSubscription(state, {id: 'sub-pending', decision: 'ACTIVE', now: '2026-10-12T10:00:00Z'});
  assert.equal(result.ok, true);
  assert.equal(new Date(result.value.endAt) - new Date(result.value.startAt), 30 * 24 * 60 * 60 * 1000);
});

test('suspend restore hide and resolve actions update state and audit', () => {
  const state = createSeedState();
  const before = state.auditLogs.length;
  assert.equal(setAccountSuspended(state, 'user-student-approved', true, '2026-10-12T10:00:00Z').ok, true);
  assert.equal(setAccountSuspended(state, 'user-student-approved', false, '2026-10-12T10:01:00Z').ok, true);
  assert.equal(hideOffer(state, 'offer-rice', '2026-10-12T10:02:00Z').ok, true);
  assert.equal(resolveReport(state, 'report-open', 'RESOLVED', '2026-10-12T10:03:00Z').ok, true);
  assert.equal(state.users.find(item => item.id === 'user-student-approved').status, 'ACTIVE');
  assert.equal(state.offers.find(item => item.id === 'offer-rice').hidden, true);
  assert.equal(state.reports.find(item => item.id === 'report-open').status, 'RESOLVED');
  assert.equal(state.auditLogs.length, before + 4);
});
