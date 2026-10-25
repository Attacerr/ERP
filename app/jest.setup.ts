// Runs before each test file.

// src/config.ts throws without these. Tests never reach these URLs: the
// Supabase client is faked below and API calls are mocked per test.
process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://supabase.test';
process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-key';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@/lib/supabase', () => require('./test-utils/fakeSupabase'));

beforeEach(() => {
  require('./test-utils/fakeSupabase').fakeAuth.reset();
  // Tests never touch the network: anything not mocked fails fast (and shows
  // up as an error state) instead of trying to reach a real server.
  globalThis.fetch = jest.fn(async () => {
    throw new TypeError('Network request blocked in tests');
  }) as unknown as typeof fetch;
});
