// Runs before every test file.

// AsyncStorage has no native module under Jest, so use its official mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Safe-area insets need native code; use the library's own mock (zero insets).
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);

// No test reaches a real server: a test that forgets to fake fetch fails loudly.
beforeEach(() => {
  global.fetch = (async (url: string) => {
    throw new Error(`Unexpected request to ${url}: fake it with tests/utils/api.ts`);
  }) as unknown as typeof fetch;
});
