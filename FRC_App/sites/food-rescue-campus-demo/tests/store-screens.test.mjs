import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedState} from '../dist/js/data/seed.mjs';
import {screensForRole} from '../dist/js/core/screens.mjs';
import {renderStoreScreen} from '../dist/js/screens/store.mjs';

test('every store screen renders meaningful app content', () => {
  const state = createSeedState();
  const params = {id: 'offer-rice', orderId: 'order-reserved'};
  for (const entry of screensForRole('store')) {
    const html = renderStoreScreen({screen: entry.id, state, params});
    assert.match(html, /class="app-screen/, entry.id);
    assert.ok(html.length > 120, entry.id);
  }
});

test('store dashboard shows required metrics and attention queue', () => {
  const html = renderStoreScreen({screen: 'store-dashboard', state: createSeedState(), params: {}});
  for (const text of ['Offer đang bán', 'Đơn hôm nay', 'Suất đã đặt', 'No-show', 'Cần xử lý']) assert.match(html, new RegExp(text));
});

test('offer form and order list expose complete management controls', () => {
  const state = createSeedState();
  const form = renderStoreScreen({screen: 'store-offer-form', state, params: {id: 'offer-rice'}});
  for (const text of ['Tên món', 'Giá gốc', 'Giá ưu đãi', 'Số lượng', 'Thành phần', 'Cảnh báo dị ứng', 'Giờ bắt đầu bán', 'Khung giờ nhận']) assert.match(form, new RegExp(text));
  const orders = renderStoreScreen({screen: 'store-orders', state, params: {}});
  for (const status of ['Đã đặt', 'Sẵn sàng', 'Đã nhận', 'Không đến nhận']) assert.match(orders, new RegExp(status));
});
