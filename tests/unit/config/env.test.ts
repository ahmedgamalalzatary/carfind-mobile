import { parseServerUrl } from '@/config/env';

describe('parseServerUrl', () => {
  it('keeps a query string or fragment out of the origin', () => {
    expect(parseServerUrl('https://api.example.com?tenant=1').apiBaseUrl).toBe('https://api.example.com/api');
    expect(parseServerUrl('https://api.example.com:8443#x').origin).toBe('https://api.example.com:8443');
  });

  it('builds the API and hubs addresses from the server origin', () => {
    expect(parseServerUrl('https://api.example.com')).toEqual({
      origin: 'https://api.example.com',
      apiBaseUrl: 'https://api.example.com/api',
      hubsBaseUrl: 'https://api.example.com/hubs',
    });
  });

  it('keeps a port and drops trailing slashes and spaces', () => {
    expect(parseServerUrl('  http://10.0.2.2:8080/// ').origin).toBe('http://10.0.2.2:8080');
  });

  it('accepts an address that already ends with /api', () => {
    expect(parseServerUrl('https://api.example.com/api/').apiBaseUrl).toBe('https://api.example.com/api');
  });

  it.each([undefined, '', '   '])('refuses a missing address (%p)', (raw) => {
    expect(() => parseServerUrl(raw)).toThrow('EXPO_PUBLIC_API_URL is not set');
  });

  it.each(['example.com', 'ftp://example.com', 'https://'])('refuses %p', (raw) => {
    expect(() => parseServerUrl(raw)).toThrow('EXPO_PUBLIC_API_URL must be');
  });
});
