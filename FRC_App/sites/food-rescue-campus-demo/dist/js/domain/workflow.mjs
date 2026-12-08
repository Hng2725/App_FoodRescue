import {createReservation, confirmPickup, submitReview} from './student-actions.mjs';
import {markOrderReady, publishOffer, saveOfferDraft} from './store-actions.mjs';
import {decideSubscription, decideVerification} from './admin-actions.mjs';

const fail = (step, result) => ({ok: false, step, ...result});

export function runAcceptanceFlow(state, {now, operationId}) {
  state.meta.operations ??= [];
  if (state.meta.operations.includes(operationId)) return {ok: true, duplicate: true, value: {}};
  const draft = structuredClone(state);
  const call = (step, operation) => { const result = operation(); if (!result.ok) throw {step, result}; return result.value; };
  try {
    call('approve-student', () => decideVerification(draft, {kind: 'student', id: 'sv-pending', decision: 'APPROVED', now}));
    call('approve-store', () => decideVerification(draft, {kind: 'store', id: 'store-v-pending', decision: 'APPROVED', now}));
    call('activate-subscription', () => decideSubscription(draft, {id: 'sub-pending', decision: 'ACTIVE', now}));
    const offer = call('save-offer', () => saveOfferDraft(draft, {storeId: 'store-pending', title: 'Cơm nấm cuối ngày', description: 'Phần cơm ấm cùng nấm và rau.', ingredients: ['Cơm', 'Nấm', 'Rau'], allergens: [], originalPrice: 52000, price: 26000, quantity: 3, saleStartAt: '2026-10-12T15:00:00.000Z', pickupStartAt: '2026-10-12T17:00:00.000Z', pickupEndAt: '2026-10-12T20:00:00.000Z'}));
    call('publish-offer', () => publishOffer(draft, offer.id));
    const order = call('reserve', () => createReservation(draft, {offerId: offer.id, studentId: 'student-pending', quantity: 1, now}));
    call('mark-ready', () => markOrderReady(draft, order.id, now));
    call('confirm-pickup', () => confirmPickup(draft, order.id, now));
    call('rate', () => submitReview(draft, {orderId: order.id, rating: 5, comment: 'Ngon, nhanh và thân thiện!'}));
    draft.meta.operations.push(operationId);
    Object.keys(state).forEach(key => delete state[key]); Object.assign(state, draft);
    return {ok: true, value: {offer: state.offers.find(item => item.id === offer.id), order: state.orders.find(item => item.id === order.id)}};
  } catch (error) {
    return fail(error.step ?? 'unknown', error.result ?? {code: 'WORKFLOW_FAILED', message: 'Luồng demo không hoàn tất.'});
  }
}

runAcceptanceFlow.forceNoShow = function forceNoShow(state, now) {
  const timestamp = new Date(now).getTime(); const changed = [];
  for (const order of state.orders) {
    if (!['RESERVED', 'READY'].includes(order.status)) continue;
    const offer = state.offers.find(item => item.id === order.offerId);
    if (!offer || new Date(offer.pickupEndAt).getTime() >= timestamp) continue;
    order.status = 'NO_SHOW'; order.updatedAt = new Date(now).toISOString(); changed.push(order);
  }
  return {ok: true, value: changed};
};
