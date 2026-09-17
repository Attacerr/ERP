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
});
