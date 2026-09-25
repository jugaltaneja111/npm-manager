/**
 * Seeds the disposable `npm-test` container (docker/test-npm) with an admin user and sample data.
 *
 *   npm run npm-test:up && npm run seed
 *
 * Runs with Node's built-in TypeScript type stripping (Node >= 22.18), no extra deps.
 * Idempotent: re-running skips anything that already exists.
 *
 * NPM 2.15 ships without a default admin. On a fresh instance (`setup: false`) the first
 * `POST /api/users` is accepted unauthenticated and made admin, so we create the admin from `.env`.
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const baseUrl = (process.env.TEST_NPM_URL ?? '').replace(/\/+$/, '');
const email = process.env.TEST_NPM_EMAIL ?? '';
const password = process.env.TEST_NPM_PASSWORD ?? '';

if (!baseUrl || !email || !password) {
  console.error(
    'Missing TEST_NPM_URL / TEST_NPM_EMAIL / TEST_NPM_PASSWORD. Copy .env.example to .env.',
  );
  process.exit(1);
}

// Guard against ever pointing this at production (port 81 on this host).
const url = new URL(baseUrl);
if (url.port !== '8181' && process.env.SEED_ALLOW_ANY_PORT !== '1') {
  console.error(`Refusing to seed ${baseUrl}: expected the npm-test instance on port 8181.`);
  process.exit(1);
}

let token = '';

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
  }
  return (text ? JSON.parse(text) : null) as T;
}

async function waitForApi(): Promise<{ setup: boolean; version: Record<string, number> }> {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${baseUrl}/api/`);
      if (res.ok) return await res.json();
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`NPM API at ${baseUrl} did not come up within 120s`);
}

type Named = { id: number; domain_names?: string[]; incoming_port?: number; name?: string };

async function ensure<T extends Named>(
  label: string,
  listPath: string,
  exists: (item: T) => boolean,
  payload: unknown,
) {
  const items = await api<T[]>('GET', listPath);
  if (items.some(exists)) {
    console.log(`  = ${label} (exists)`);
    return;
  }
  await api('POST', listPath, payload);
  console.log(`  + ${label}`);
}

/**
 * Custom ("other") certificate from a self-signed openssl cert, so the app's certificate picker and
 * expiry warnings have data. Let's Encrypt can't issue certificates to this local instance.
 */
async function ensureSelfSignedCert(niceName: string, domain: string, days: number) {
  const certs = await api<{ nice_name: string }[]>('GET', '/nginx/certificates');
  if (certs.some((c) => c.nice_name === niceName)) {
    console.log(`  = certificate "${niceName}" (exists)`);
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'npm-seed-'));
  try {
    const key = join(dir, 'key.pem');
    const crt = join(dir, 'cert.pem');
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        key,
        '-out',
        crt,
        '-days',
        String(days),
        '-subj',
        `/CN=${domain}`,
      ],
      { stdio: 'ignore' },
    );

    const created = await api<{ id: number }>('POST', '/nginx/certificates', {
      provider: 'other',
      nice_name: niceName,
    });
    const form = new FormData();
    form.append('certificate', new Blob([readFileSync(crt)]), 'cert.pem');
    form.append('certificate_key', new Blob([readFileSync(key)]), 'key.pem');
    const res = await fetch(`${baseUrl}/api/nginx/certificates/${created.id}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    if (!res.ok) throw new Error(`upload certificate -> ${res.status}: ${await res.text()}`);
    console.log(`  + certificate "${niceName}" (${days} days)`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  const status = await waitForApi();
  const v = status.version;
  console.log(`npm-test ${v.major}.${v.minor}.${v.revision} at ${baseUrl}, setup=${status.setup}`);

  if (!status.setup) {
    console.log('Creating initial admin user (setup mode)');
    await api('POST', '/users', {
      name: 'Test Admin',
      nickname: 'Admin',
      email,
      roles: ['admin'],
      is_disabled: false,
      auth: { type: 'password', secret: password },
    });
  }

  const login = await api<{ token?: string; requires_2fa?: boolean }>('POST', '/tokens', {
    identity: email,
    secret: password,
  });
  if (!login.token) throw new Error('Login did not return a token (2FA enabled on test admin?)');
  token = login.token;
  console.log('Logged in');

  await ensure<Named & { name: string }>(
    'access list "Home LAN"',
    '/nginx/access-lists',
    (a) => a.name === 'Home LAN',
    {
      name: 'Home LAN',
      satisfy_any: true,
      pass_auth: false,
      items: [{ username: 'demo', password: 'demo-password' }],
      clients: [{ address: '192.168.0.0/24', directive: 'allow' }],
    },
  );

  const proxyHosts: [string, string, number][] = [
    ['app.npm-test.local', 'whoami.internal', 8080],
    ['grafana.npm-test.local', '192.168.0.50', 3000],
  ];
  for (const [domain, host, port] of proxyHosts) {
    await ensure<Named>(
      `proxy host ${domain}`,
      '/nginx/proxy-hosts',
      (h) => !!h.domain_names?.includes(domain),
      {
        domain_names: [domain],
        forward_scheme: 'http',
        forward_host: host,
        forward_port: port,
        block_exploits: true,
        allow_websocket_upgrade: true,
        access_list_id: 0,
        certificate_id: 0,
        meta: {},
        locations: [],
        advanced_config: '',
      },
    );
  }

  await ensure<Named>(
    'redirection host old.npm-test.local',
    '/nginx/redirection-hosts',
    (h) => !!h.domain_names?.includes('old.npm-test.local'),
    {
      domain_names: ['old.npm-test.local'],
      forward_scheme: 'https',
      forward_http_code: 301,
      forward_domain_name: 'new.npm-test.local',
      preserve_path: true,
      certificate_id: 0,
      meta: {},
      advanced_config: '',
    },
  );

  await ensure<Named>(
    'stream :9000 -> 192.168.0.60:22',
    '/nginx/streams',
    (s) => s.incoming_port === 9000,
    {
      incoming_port: 9000,
      forwarding_host: '192.168.0.60',
      forwarding_port: 22,
      tcp_forwarding: true,
      udp_forwarding: false,
      meta: {},
    },
  );

  await ensureSelfSignedCert('Test cert (expiring soon)', 'expiring.npm-test.local', 20);
  await ensureSelfSignedCert('Test cert (valid)', '*.npm-test.local', 365);

  console.log('Seed complete');
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
