import {create} from 'zustand';
import {useSession} from '../../shared/session/session-store';

function generateUuidV4(): string {
  const cryptoObj = (
    globalThis as {crypto?: {randomUUID?: () => string; getRandomValues?: (arr: Uint8Array) => Uint8Array}}
  ).crypto;
  if (typeof cryptoObj?.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof cryptoObj?.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] % 16) + 64;
  bytes[8] = (bytes[8] % 64) + 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

interface CheckoutAttemptState {
  userId: string | null;
  signature: string | null;
  key: string | null;
  resolveKey(userId: string, signature: string): string;
  reset(): void;
}

export const useCheckoutAttempt = create<CheckoutAttemptState>((set, get) => ({
  userId: null,
  signature: null,
  key: null,
  resolveKey(userId, signature) {
    const current = get();
    if (current.userId === userId && current.signature === signature && current.key) {
      return current.key;
    }
    const nextKey = generateUuidV4();
    set({userId, signature, key: nextKey});
    return nextKey;
  },
  reset() {
    set({userId: null, signature: null, key: null});
  },
}));

useSession.subscribe((state, previous) => {
  if (!state.user && previous.user) {
    useCheckoutAttempt.getState().reset();
  }
});
