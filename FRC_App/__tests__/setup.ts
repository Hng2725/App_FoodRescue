import mockSafeArea from 'react-native-safe-area-context/jest/mock';

jest.mock('react-native-safe-area-context', () => mockSafeArea);
jest.mock('react-native-keychain', () => ({
  ACCESSIBLE: {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device'},
  getGenericPassword: jest.fn().mockResolvedValue(false),
  setGenericPassword: jest.fn().mockResolvedValue({}),
  resetGenericPassword: jest.fn().mockResolvedValue(true),
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {configure: jest.fn(), hasPlayServices: jest.fn(), signIn: jest.fn()},
  isSuccessResponse: jest.fn(),
}));
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(), keepLocalCopy: jest.fn(), types: {images: 'image/*', pdf: 'application/pdf'},
}));
jest.mock('react-native-blob-util', () => ({fs: {}}));
jest.mock('@react-native-community/geolocation', () => ({
  setRNConfiguration: jest.fn(), getCurrentPosition: jest.fn(),
}));
jest.mock('../src/shared/api/native-transport', () => ({
  nativeTransport: (url: string, options: RequestInit) => globalThis.fetch(url, options),
}));
