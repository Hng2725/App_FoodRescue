import test from 'node:test';
import assert from 'node:assert/strict';
import {SEED_VERSION, createSeedState} from '../dist/js/data/seed.mjs';
import {createDemoStore} from '../dist/js/core/store.mjs';

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
}

test('seed covers all canonical statuses', () => {
  const state = createSeedState();

  assert.equal(state.version, SEED_VERSION);
  assert.deepEqual(new Set(state.studentVerifications.map(item => item.status)), new Set(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED']));
  assert.deepEqual(new Set(state.storeVerifications.map(item => item.status)), new Set(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED']));
  assert.deepEqual(new Set(state.subscriptions.map(item => item.status)), new Set(['PENDING', 'ACTIVE', 'REJECTED', 'EXPIRED']));
  assert.deepEqual(new Set(state.offers.map(item => item.status)), new Set(['DRAFT', 'PUBLISHED', 'SOLD_OUT', 'EXPIRED', 'CANCELLED']));
  assert.deepEqual(new Set(state.orders.map(item => item.status)), new Set(['RESERVED', 'READY', 'PICKED_UP', 'CANCELLED_BY_STUDENT', 'CANCELLED_BY_STORE', 'NO_SHOW']));
});

test('store persists updates and notifies once', () => {
  const storage = memoryStorage();
  const store = createDemoStore({storage});
  let notifications = 0;
  store.subscribe(() => { notifications += 1; });

  const result = store.update(draft => {
    draft.storeProfiles[0].name = 'Bếp Xanh Mới';
    return 'saved';
  });

  assert.equal(result, 'saved');
  assert.equal(store.getState().storeProfiles[0].name, 'Bếp Xanh Mới');
  assert.equal(JSON.parse(storage.getItem('frc-demo-state-v1')).storeProfiles[0].name, 'Bếp Xanh Mới');
  assert.equal(notifications, 1);
});

test('reset restores a fresh seed', () => {
  const store = createDemoStore({storage: memoryStorage()});
  store.update(draft => { draft.offers[0].remaining = 0; });
  const beforeReset = store.getState();

  const resetState = store.reset();

  assert.deepEqual(resetState, createSeedState());
  assert.notStrictEqual(resetState, beforeReset);
  resetState.offers[0].title = 'Changed outside';
  assert.notEqual(store.getState().offers[0].title, 'Changed outside');
});

test('corrupt or old persisted data resets safely', () => {
  for (const value of ['{broken', JSON.stringify({version: SEED_VERSION - 1, offers: []})]) {
    const storage = memoryStorage({'frc-demo-state-v1': value});
    const store = createDemoStore({storage});

    assert.deepEqual(store.getState(), createSeedState());
    assert.equal(JSON.parse(storage.getItem('frc-demo-state-v1')).version, SEED_VERSION);
  }
});
