import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedState} from '../dist/js/data/seed.mjs';
import {cancelReservation, confirmPickup, createReservation, submitReport, submitReview} from '../dist/js/domain/student-actions.mjs';

test('valid reservation reduces stock and creates a reserved order', () => {
  const state = createSeedState();
  const before = state.offers.find(item => item.id === 'offer-rice').remaining;
  const result = createReservation(state, {offerId: 'offer-rice', studentId: 'student-approved', quantity: 1, now: '2026-10-12T10:00:00.000Z'});
  assert.equal(result.ok, true);
  assert.equal(state.offers.find(item => item.id === 'offer-rice').remaining, before - 1);
  assert.equal(state.orders.find(item => item.id === result.value.id).status, 'RESERVED');
});

test('sold-out and unverified reservations fail without mutation', () => {
  for (const input of [
    {offerId: 'offer-bowl', studentId: 'student-approved', quantity: 1},
    {offerId: 'offer-rice', studentId: 'student-pending', quantity: 1},
  ]) {
    const state = createSeedState();
    const snapshot = JSON.stringify(state);
    const result = createReservation(state, {...input, now: '2026-10-12T10:00:00.000Z'});
    assert.equal(result.ok, false);
    assert.equal(JSON.stringify(state), snapshot);
  }
});

test('cancellation restores stock before the deadline and blocks at the deadline', () => {
  const valid = createSeedState();
  const before = valid.offers.find(item => item.id === 'offer-rice').remaining;
  assert.equal(cancelReservation(valid, 'order-reserved', '2026-10-12T16:59:00.000Z').ok, true);
  assert.equal(valid.offers.find(item => item.id === 'offer-rice').remaining, before + 2);
  assert.equal(valid.orders.find(item => item.id === 'order-reserved').status, 'CANCELLED_BY_STUDENT');

  const late = createSeedState();
  assert.equal(cancelReservation(late, 'order-reserved', '2026-10-12T18:00:00.000Z').code, 'CANCEL_DEADLINE_PASSED');
  assert.equal(late.orders.find(item => item.id === 'order-reserved').status, 'RESERVED');
});

test('pickup succeeds only inside the pickup window', () => {
  const valid = createSeedState();
  assert.equal(confirmPickup(valid, 'order-ready', '2026-10-12T16:30:00.000Z').ok, true);
  assert.equal(valid.orders.find(item => item.id === 'order-ready').status, 'PICKED_UP');

  const early = createSeedState();
  assert.equal(confirmPickup(early, 'order-ready', '2026-10-12T14:59:00.000Z').code, 'OUTSIDE_PICKUP_WINDOW');
});

test('only one review is accepted for a picked-up order', () => {
  const state = createSeedState();
  const input = {orderId: 'order-picked', rating: 5, comment: 'Ngon và nhanh!'};
  assert.equal(submitReview(state, input).ok, true);
  assert.equal(submitReview(state, input).code, 'ALREADY_REVIEWED');
  assert.equal(state.reviews.length, 1);
});

test('student report creates an open admin-visible item', () => {
  const state = createSeedState();
  const result = submitReport(state, {reporterUserId: 'user-student-approved', offerId: 'offer-rice', reason: 'Thông tin chưa đúng', detail: 'Mô tả cần cập nhật.'});
  assert.equal(result.ok, true);
  assert.equal(state.reports.at(-1).status, 'OPEN');
  assert.equal(state.reports.at(-1).offerId, 'offer-rice');
});
