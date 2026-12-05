// Runs before the test framework loads: the app's server address for tests (never a real server;
// fetch is faked in every test).
process.env.EXPO_PUBLIC_API_URL = 'https://api.test';
