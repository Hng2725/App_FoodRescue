import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedState} from '../dist/js/data/seed.mjs';
import {screensForRole} from '../dist/js/core/screens.mjs';
import {filterOffers} from '../dist/js/domain/student-actions.mjs';
import {renderStudentScreen} from '../dist/js/screens/student.mjs';

test('student home exposes all four discovery sections', () => {
  const html = renderStudentScreen({screen: 'student-home', state: createSeedState(), params: {}});
  for (const title of ['Gần bạn', 'Sắp hết giờ', 'Giá tốt hôm nay', 'Cửa hàng nổi bật']) assert.match(html, new RegExp(title));
});

test('offer filters honor distance price pickup time and stock', () => {
  const state = createSeedState();
  assert.deepEqual(filterOffers(state, {distanceKm: 1, maxPrice: 30000, inStock: true}).map(item => item.id), ['offer-rice']);
  assert.deepEqual(filterOffers(state, {distanceKm: 1, pickup: '18:00', inStock: true}).map(item => item.id), ['offer-rice', 'offer-salad']);
  assert.deepEqual(filterOffers(state, {distanceKm: 10, inStock: false}).map(item => item.id), ['offer-rice', 'offer-salad']);
});

test('offer detail prioritizes decision information', () => {
  const html = renderStudentScreen({screen: 'student-offer-detail', state: createSeedState(), params: {id: 'offer-rice'}});
  for (const content of ['29.000', 'Còn 3 suất', 'Khung giờ nhận', 'Hạn hủy', 'Thành phần', 'Dị ứng']) assert.match(html, new RegExp(content));
});

test('every student render key produces an app screen', () => {
  const state = createSeedState();
  const params = {id: 'offer-rice', storeId: 'store-active', orderId: 'order-ready'};
  for (const entry of screensForRole('student')) {
    const html = renderStudentScreen({screen: entry.id, state, params});
    assert.match(html, /class="app-screen/, entry.id);
    assert.ok(html.length > 120, entry.id);
  }
});

test('unverified students see a verification gate instead of reservation', () => {
  const state = createSeedState();
  state.session.userId = 'user-student-pending';
  const html = renderStudentScreen({screen: 'student-offer-detail', state, params: {id: 'offer-rice'}});
  assert.match(html, /Cần xác minh sinh viên/);
  assert.doesNotMatch(html, /data-action="reserve-offer"/);
});
