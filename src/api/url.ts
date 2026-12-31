/** Default NPM admin/API port, used when the user types a bare IP or hostname without scheme or port. */
export const NPM_DEFAULT_PORT = 81;

/**
 * Turns what the user typed into a base URL without trailing slash or `/api`.
 *   192.168.0.19            -> http://192.168.0.19:81
 *   100.64.0.4:8181         -> http://100.64.0.4:8181
 *   npm.example.com         -> https://npm.example.com   (dotted hostnames default to https)
 *   npm.example.com:8443    -> https://npm.example.com:8443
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
    if (isDomain) {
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

/**
 * True for addresses that stay on a LAN, Tailscale/CGNAT, loopback, or a local name.
 * Public dotted hostnames and public IPs return false.
 */
export function isLocalAddress(baseUrl: string): boolean {
  let hostname: string;
  try {
    hostname = new URL(baseUrl).hostname.toLowerCase().replace(/^\[|\]$/g, '');
  } catch {
    return false;
  }
  if (
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.lan') ||
    hostname.endsWith('.home') ||
    hostname.endsWith('.internal')
  ) {
    return true;
  }
  if (!hostname.includes('.') && !hostname.includes(':')) return true;

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  // Unique-local and link-local IPv6.
  if (hostname.includes(':')) {
    return (
      hostname.startsWith('fc') ||
      hostname.startsWith('fd') ||
      hostname.startsWith('fe80:') ||
      hostname === '::1'
    );
  }
  return false;
}

/** Plain HTTP to a public hostname or IP, which needs an extra confirmation. */
export function isPublicPlainHttp(baseUrl: string): boolean {
  return isPlainHttp(baseUrl) && !isLocalAddress(baseUrl);
}
