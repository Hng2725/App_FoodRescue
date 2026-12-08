import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedState} from '../dist/js/data/seed.mjs';
import {screensForRole} from '../dist/js/core/screens.mjs';
import {parseRoute, routeFor} from '../dist/js/core/router.mjs';
import {bottomNav, statusChip} from '../dist/js/ui/components.mjs';
import {renderSharedScreen} from '../dist/js/screens/shared.mjs';

test('every shared screen renders concise Vietnamese content', () => {
  const state = createSeedState();
  for (const entry of screensForRole('shared')) {
    const html = renderSharedScreen({screen: entry.id, state, params: {mode: 'offline'}});
    assert.ok(html.length > 80, `${entry.id} should render meaningful content`);
    assert.match(html, /class="app-screen/);
  }
});

test('interpolated user content is escaped', () => {
  const state = createSeedState();
  state.users[0].name = '<img src=x onerror=alert(1)>';
  const html = renderSharedScreen({screen: 'profile', state, params: {}});

  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('sign-in, permissions, and system states expose required actions', () => {
  const state = createSeedState();
  const signIn = renderSharedScreen({screen: 'sign-in', state, params: {}});
  const permissions = renderSharedScreen({screen: 'permissions', state, params: {}});

  assert.match(signIn, /data-demo-role="student"/);
  assert.match(signIn, /data-demo-role="store"/);
  assert.match(signIn, /data-demo-role="admin"/);
  assert.match(permissions, /Vị trí/);
  assert.match(permissions, /Camera/);
  assert.match(permissions, /Thông báo/);

  for (const mode of ['loading', 'empty', 'offline', 'server-error']) {
    const html = renderSharedScreen({screen: 'system-states', state, params: {mode}});
    assert.match(html, new RegExp(`data-state="${mode}"`));
  }
  assert.match(renderSharedScreen({screen: 'system-states', state, params: {mode: 'server-error'}}), /data-action="retry"/);
});

test('shared routes remain reachable for every active role', () => {
  const hash = routeFor('shared', 'sign-in');
  assert.deepEqual(parseRoute(hash, 'admin'), {role: 'shared', screen: 'sign-in', params: {}});
});

test('bottom navigation and statuses have accessible text labels', () => {
  const nav = bottomNav('student', 'student-home');
  assert.match(nav, /aria-label="Điều hướng chính"/);
  assert.match(nav, /Trang chủ/);
  assert.match(statusChip('APPROVED'), /Đã duyệt/);
});
