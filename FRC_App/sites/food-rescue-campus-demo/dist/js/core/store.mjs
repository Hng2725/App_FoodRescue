import {SEED_VERSION, createSeedState} from '../data/seed.mjs';

export const STORAGE_KEY = 'frc-demo-state-v1';

const clone = value => typeof structuredClone === 'function'
  ? structuredClone(value)
  : JSON.parse(JSON.stringify(value));

function isValidState(value) {
  return Boolean(value && typeof value === 'object' && value.version === SEED_VERSION && Array.isArray(value.offers));
}

export function createDemoStore({storage, initialState} = {}) {
  const persistence = storage ?? globalThis.localStorage;
  const listeners = new Set();

  const load = () => {
    try {
      const saved = persistence?.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (isValidState(parsed)) return clone(parsed);
      }
    } catch {}

    const candidate = isValidState(initialState) ? clone(initialState) : createSeedState();
    persistence?.setItem(STORAGE_KEY, JSON.stringify(candidate));
    return candidate;
  };

  let state = load();

  const persist = () => persistence?.setItem(STORAGE_KEY, JSON.stringify(state));
  const emit = () => listeners.forEach(listener => listener(clone(state)));

  return {
    getState() {
      return clone(state);
    },
    update(mutator) {
      const draft = clone(state);
      const result = mutator(draft);
      state = draft;
      persist();
      emit();
      return result;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reset() {
      state = createSeedState();
      persist();
      emit();
      return clone(state);
    },
  };
}
