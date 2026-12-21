require('./scripts/write-runtime.cjs')();

module.exports = {
  preset: '@react-native/jest-preset',
  setupFilesAfterEnv: ['./__tests__/setup.ts'],
  testMatch: ['**/__tests__/**/*.test.[jt]s?(x)'],
  moduleNameMapper: {
    '^@frc-icons/(.*)$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-native-screens|react-native-safe-area-context|react-native-svg|lucide-react-native)/)',
  ],
  collectCoverageFrom: [
    'src/shared/api/{client,envelope}.ts',
    'src/shared/session/session-store.ts',
    'src/features/auth/validation.ts',
    'src/app/navigation/linking.ts',
    'src/features/cart/api/cart-api.ts',
    'src/features/orders/checkout-attempt.ts',
    'src/features/orders/api/orders-api.ts',
    'src/features/engagement/api/engagement-api.ts',
  ],
};
