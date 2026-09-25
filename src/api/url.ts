/** Default NPM admin/API port, used when the user types a bare IP or hostname without scheme or port. */
export const NPM_DEFAULT_PORT = 81;

/**
 * Turns what the user typed into a base URL without trailing slash or `/api`.
 *   192.168.0.19            -> http://192.168.0.19:81
 *   100.64.0.4:8181         -> http://100.64.0.4:8181
 *   npm.example.com         -> https://npm.example.com   (hostnames with a dot default to https)
 *   https://npm.example.com/api/ -> https://npm.example.com
 * Returns null when the input can't be a valid http(s) URL.
 */
export function normalizeBaseUrl(input: string): string | null {
  let value = input.trim();
  if (!value) return null;

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    const hostPort = value.split('/')[0];
    const host = hostPort.replace(/:\d+$/, '');
    const hasPort = hostPort !== host;
    const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
    const isDomain = !isIp && host.includes('.');
    if (isDomain && !hasPort) {
      value = `https://${value}`;
    } else {
      value = `http://${hasPort ? value : value.replace(host, `${host}:${NPM_DEFAULT_PORT}`)}`;
    }
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!url.hostname) return null;

  const path = url.pathname.replace(/\/+$/, '').replace(/\/api$/, '');
  return `${url.protocol}//${url.host}${path}`;
}

export function isPlainHttp(baseUrl: string): boolean {
  return baseUrl.toLowerCase().startsWith('http://');
}
