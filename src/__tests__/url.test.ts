import { isPlainHttp, normalizeBaseUrl } from '@/api/url';

describe('normalizeBaseUrl', () => {
  it.each([
    ['192.168.0.19', 'http://192.168.0.19:81'],
    ['192.168.0.19:8181', 'http://192.168.0.19:8181'],
    ['100.64.0.4:81/', 'http://100.64.0.4:81'],
    ['home-vps', 'http://home-vps:81'],
    ['npm.example.com', 'https://npm.example.com'],
    ['npm.example.com:8443', 'http://npm.example.com:8443'],
    ['https://npm.example.com/api/', 'https://npm.example.com'],
    ['  http://192.168.0.19:81/api  ', 'http://192.168.0.19:81'],
    ['https://example.com/npm/', 'https://example.com/npm'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeBaseUrl(input)).toBe(expected);
  });

  it.each(['', '   ', 'ftp://host', 'http://'])('rejects %p', (input) => {
    expect(normalizeBaseUrl(input)).toBeNull();
  });

  it('flags plain http', () => {
    expect(isPlainHttp('http://192.168.0.19:81')).toBe(true);
    expect(isPlainHttp('https://npm.example.com')).toBe(false);
  });
});
