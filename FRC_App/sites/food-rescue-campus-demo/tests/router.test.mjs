import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoute, routeFor} from '../dist/js/core/router.mjs';

test('valid hashes round-trip with query parameters', () => {
  const hash = routeFor('student', 'student-offer-detail', {id: 'offer-rice', from: 'home'});
  assert.equal(hash, '#/student/student-offer-detail?id=offer-rice&from=home');
  assert.deepEqual(parseRoute(hash, 'student'), {
    role: 'student',
    screen: 'student-offer-detail',
    params: {id: 'offer-rice', from: 'home'},
  });
});

test('unknown and cross-role routes resolve to the active role home', () => {
  assert.deepEqual(parseRoute('#/student/not-a-screen', 'student'), {role: 'student', screen: 'student-home', params: {}});
  assert.deepEqual(parseRoute('#/admin/admin-dashboard', 'student'), {role: 'student', screen: 'student-home', params: {}});
  assert.deepEqual(parseRoute('', 'store'), {role: 'store', screen: 'store-dashboard', params: {}});
});
