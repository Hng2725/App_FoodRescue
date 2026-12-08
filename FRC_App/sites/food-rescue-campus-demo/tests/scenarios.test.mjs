import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedState} from '../dist/js/data/seed.mjs';
import {screenById} from '../dist/js/core/screens.mjs';
import {SCENARIOS, applyScenario} from '../dist/js/core/scenarios.mjs';

const expectedIds = ['happy-path', 'pending-verification', 'rejected-verification', 'expired-subscription', 'sold-out', 'late-cancellation', 'no-show', 'offline', 'server-error'];

test('every scenario is deterministic and returns a valid target route', () => {
  assert.deepEqual(SCENARIOS.map(item => item.id), expectedIds);
  for (const scenario of SCENARIOS) {
    const first = createSeedState(); const second = createSeedState();
    const routeA = applyScenario(first, scenario.id); const routeB = applyScenario(second, scenario.id);
    assert.deepEqual(first, second, scenario.id);
    assert.deepEqual(routeA, routeB, scenario.id);
    assert.ok(screenById(routeA.role, routeA.screen), scenario.id);
  }
});

test('named scenarios expose their intended edge states', () => {
  const pending = createSeedState(); applyScenario(pending, 'pending-verification');
  assert.equal(pending.studentVerifications.find(item => item.id === 'sv-pending').status, 'PENDING');
  const expired = createSeedState(); applyScenario(expired, 'expired-subscription');
  assert.equal(expired.subscriptions.find(item => item.storeId === 'store-active').status, 'EXPIRED');
  const soldOut = createSeedState(); applyScenario(soldOut, 'sold-out');
  assert.equal(soldOut.offers.find(item => item.id === 'offer-rice').remaining, 0);
  const offline = createSeedState(); applyScenario(offline, 'offline');
  assert.equal(offline.ui.offline, true);
  const server = createSeedState(); applyScenario(server, 'server-error');
  assert.equal(server.ui.serverError, true);
});
