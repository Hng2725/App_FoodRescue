import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedState} from '../dist/js/data/seed.mjs';
import {renderStudentScreen} from '../dist/js/screens/student.mjs';

test('sold-out offer detail replaces the reservation action with a clear state', () => {
  const state = createSeedState();
  const offer = state.offers.find(item => item.id === 'offer-rice');
  offer.remaining = 0;
  offer.status = 'SOLD_OUT';

  const html = renderStudentScreen({screen: 'student-offer-detail', state, params: {id: offer.id}});

  assert.match(html, /Đã hết suất/);
  assert.doesNotMatch(html, /data-action="reserve-offer"/);
});

test('a direct checkout link cannot render a reservation form for sold-out food', () => {
  const state = createSeedState();
  const offer = state.offers.find(item => item.id === 'offer-rice');
  offer.remaining = 0;
  offer.status = 'SOLD_OUT';

  const html = renderStudentScreen({screen: 'student-checkout', state, params: {id: offer.id}});

  assert.match(html, /Suất ăn đã hết/);
  assert.doesNotMatch(html, /data-form="reservation"/);
});
