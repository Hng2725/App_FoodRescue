import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedState} from '../dist/js/data/seed.mjs';
import {runAcceptanceFlow} from '../dist/js/domain/workflow.mjs';

test('mandatory cross-role flow reaches pickup and rating', () => {
  const state = createSeedState();
  const result = runAcceptanceFlow(state, {now: '2026-10-12T17:30:00.000Z', operationId: 'acceptance-1'});

  assert.equal(result.ok, true);
  assert.equal(state.studentVerifications.find(item => item.id === 'sv-pending').status, 'APPROVED');
  assert.equal(state.storeVerifications.find(item => item.id === 'store-v-pending').status, 'APPROVED');
  assert.equal(state.subscriptions.find(item => item.id === 'sub-pending').status, 'ACTIVE');
  assert.equal(result.value.offer.status, 'PUBLISHED');
  assert.equal(result.value.order.status, 'PICKED_UP');
  assert.equal(state.reviews.some(item => item.orderId === result.value.order.id), true);
  assert.equal(state.notifications.some(item => item.type === 'ORDER_READY' && item.orderId === result.value.order.id), true);
});

test('repeating one operation id never duplicates inventory or records', () => {
  const state = createSeedState();
  const first = runAcceptanceFlow(state, {now: '2026-10-12T17:30:00.000Z', operationId: 'same-flow'});
  const snapshot = JSON.stringify({orders: state.orders, reviews: state.reviews, offers: state.offers, notifications: state.notifications});
  const second = runAcceptanceFlow(state, {now: '2026-10-12T17:30:00.000Z', operationId: 'same-flow'});

  assert.equal(first.ok, true);
  assert.equal(second.duplicate, true);
  assert.equal(JSON.stringify({orders: state.orders, reviews: state.reviews, offers: state.offers, notifications: state.notifications}), snapshot);
});

test('forced no-show updates only overdue reserved or ready orders', () => {
  const state = createSeedState();
  const beforePicked = state.orders.find(item => item.id === 'order-picked').status;
  const result = runAcceptanceFlow.forceNoShow(state, '2026-10-13T23:00:00.000Z');
  assert.equal(result.ok, true);
  assert.equal(state.orders.find(item => item.id === 'order-picked').status, beforePicked);
  assert.ok(result.value.every(item => item.status === 'NO_SHOW'));
});
