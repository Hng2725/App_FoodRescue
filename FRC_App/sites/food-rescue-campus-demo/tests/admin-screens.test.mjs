import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedState} from '../dist/js/data/seed.mjs';
import {screensForRole} from '../dist/js/core/screens.mjs';
import {renderAdminScreen} from '../dist/js/screens/admin.mjs';

test('every admin screen renders meaningful app content', () => {
  const state = createSeedState();
  const params = {id: 'sv-pending', reportId: 'report-open', userId: 'user-suspended'};
  for (const entry of screensForRole('admin')) {
    const html = renderAdminScreen({screen: entry.id, state, params});
    assert.match(html, /class="app-screen/, entry.id);
    assert.ok(html.length > 120, entry.id);
  }
});

test('admin dashboard exposes five totals and three approval queues', () => {
  const html = renderAdminScreen({screen: 'admin-dashboard', state: createSeedState(), params: {}});
  for (const text of ['Người dùng', 'Cửa hàng', 'Offer', 'Đơn hàng', 'Gói hoạt động', 'Sinh viên', 'Cửa hàng chờ duyệt', 'Gói đăng ký']) assert.match(html, new RegExp(text));
});

test('approval report and audit screens expose required decisions', () => {
  const state = createSeedState();
  for (const screen of ['admin-student-review', 'admin-store-review', 'admin-subscription-review']) {
    const html = renderAdminScreen({screen, state, params: {id: screen === 'admin-student-review' ? 'sv-pending' : screen === 'admin-store-review' ? 'store-v-pending' : 'sub-pending'}});
    assert.match(html, /data-action="approve-/);
    assert.match(html, /data-action="reject-/);
  }
  assert.match(renderAdminScreen({screen: 'admin-report-detail', state, params: {reportId: 'report-open'}}), /Xử lý báo cáo/);
  assert.match(renderAdminScreen({screen: 'admin-audit', state, params: {}}), /Nhật ký/);
});
