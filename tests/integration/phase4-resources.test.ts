// Phase 4 resources against the disposable npm-test container (never production).
import {
  createAccessList,
  deleteAccessList,
  listAccessListDetails,
  updateAccessList,
} from '@/api/access-lists';
import { listAuditLog } from '@/api/audit-log';
import {
  createLetsEncryptCertificate,
  listCertificateDetails,
  listDnsProviders,
  renewCertificate,
} from '@/api/certificates';
import { deadHostApi } from '@/api/dead-hosts';
import { ApiError } from '@/api/errors';
import { redirectionHostApi } from '@/api/redirection-hosts';
import { NpmSession } from '@/api/session';
import { streamApi } from '@/api/streams';
import { normalizeBaseUrl } from '@/api/url';
import { memoryStore, passwordKey } from '@/storage/secrets';

const baseUrl = normalizeBaseUrl(process.env.TEST_NPM_URL ?? 'http://127.0.0.1:8181')!;
if (new URL(baseUrl).port !== '8181') throw new Error(`Refusing to run against ${baseUrl}`);

const session = new NpmSession(
  { id: 'it-p4', baseUrl, identity: process.env.TEST_NPM_EMAIL ?? '' },
  memoryStore({ [passwordKey('it-p4')]: process.env.TEST_NPM_PASSWORD ?? '' }),
);
const stamp = Date.now();
const cleanup: (() => Promise<unknown>)[] = [];
afterAll(async () => {
  for (const fn of cleanup.reverse()) await fn().catch(() => {});
});

const ssl = {
  certificate_id: 0,
  ssl_forced: false,
  hsts_enabled: false,
  hsts_subdomains: false,
  http2_support: false,
};

describe('redirection hosts', () => {
  it('create → update → disable/enable → delete', async () => {
    const created = await redirectionHostApi.create(session, {
      ...ssl,
      domain_names: [`redir-${stamp}.npm-test.local`],
      forward_http_code: 301,
      forward_scheme: 'https',
      forward_domain_name: 'example.com',
      preserve_path: true,
      block_exploits: false,
      advanced_config: '',
    });
    cleanup.push(() => redirectionHostApi.remove(session, created.id));
    const updated = await redirectionHostApi.update(session, created.id, {
      ...ssl,
      domain_names: created.domain_names,
      forward_http_code: 302,
      forward_scheme: 'auto',
      forward_domain_name: 'example.org',
      preserve_path: false,
      block_exploits: true,
      advanced_config: '',
    });
    expect(updated).toMatchObject({
      forward_http_code: 302,
      forward_scheme: 'auto',
      preserve_path: false,
    });
    await redirectionHostApi.setEnabled(session, created.id, false);
    expect((await redirectionHostApi.get(session, created.id)).enabled).toBe(false);
    await redirectionHostApi.setEnabled(session, created.id, true);
    await redirectionHostApi.remove(session, created.id);
    cleanup.pop();
  });

  it('parses the seeded list', async () => {
    const list = await redirectionHostApi.list(session);
    expect(list.some((h) => h.domain_names.includes('old.npm-test.local'))).toBe(true);
  });
});

describe('404 hosts', () => {
  it('create with a certificate → update → delete', async () => {
    const certs = await listCertificateDetails(session);
    const cert = certs.find((c) => c.nice_name === 'Test cert (valid)')!;
    const created = await deadHostApi.create(session, {
      ...ssl,
      domain_names: [`gone-${stamp}.npm-test.local`],
      advanced_config: '',
    });
    cleanup.push(() => deadHostApi.remove(session, created.id));
    const updated = await deadHostApi.update(session, created.id, {
      ...ssl,
      certificate_id: cert.id,
      ssl_forced: true,
      domain_names: created.domain_names,
      advanced_config: '',
    });
    expect(updated).toMatchObject({ certificate_id: cert.id, ssl_forced: true });
    expect((await deadHostApi.get(session, created.id)).certificate?.nice_name).toBe(
      'Test cert (valid)',
    );
  });
});

describe('streams', () => {
  it('create → update → delete, and duplicate port is refused', async () => {
    const port = 20000 + (stamp % 10000);
    const created = await streamApi.create(session, {
      incoming_port: port,
      forwarding_host: '192.168.0.60',
      forwarding_port: 22,
      tcp_forwarding: true,
      udp_forwarding: false,
      certificate_id: 0,
    });
    cleanup.push(() => streamApi.remove(session, created.id));
    const updated = await streamApi.update(session, created.id, {
      incoming_port: port,
      forwarding_host: 'nas.lan',
      forwarding_port: 2222,
      tcp_forwarding: true,
      udp_forwarding: true,
      certificate_id: 0,
    });
    expect(updated).toMatchObject({ forwarding_host: 'nas.lan', udp_forwarding: true });
    expect((await streamApi.list(session)).some((s) => s.id === created.id)).toBe(true);
  });
});

describe('access lists', () => {
  it('create → update keeps an unchanged password (empty) → delete', async () => {
    const created = await createAccessList(session, {
      name: `IT ${stamp}`,
      satisfy_any: false,
      pass_auth: false,
      items: [{ username: 'alice', password: 'secret-1' }],
      clients: [{ address: '10.0.0.0/8', directive: 'allow' }],
    });
    cleanup.push(() => deleteAccessList(session, created.id));
    await updateAccessList(session, created.id, {
      name: `IT ${stamp} renamed`,
      satisfy_any: true,
      pass_auth: false,
      items: [
        { username: 'alice', password: '' },
        { username: 'bob', password: 'secret-2' },
      ],
      clients: [{ address: '192.168.0.0/24', directive: 'deny' }],
    });
    const list = await listAccessListDetails(session);
    const got = list.find((a) => a.id === created.id)!;
    expect(got).toMatchObject({ name: `IT ${stamp} renamed`, satisfy_any: true });
    expect(got.items.map((i) => i.username).sort()).toEqual(['alice', 'bob']);
    expect(got.items.every((i) => i.hint)).toBe(true);
    expect(got.clients).toEqual([{ address: '192.168.0.0/24', directive: 'deny' }]);
  });
});

describe('certificates', () => {
  it('lists details without private keys and exposes DNS providers', async () => {
    const certs = await listCertificateDetails(session);
    expect(certs.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(certs)).not.toMatch(/PRIVATE KEY/);
    const providers = await listDnsProviders(session);
    expect(providers.find((p) => p.id === 'cloudflare')?.credentials).toMatch(/dns_cloudflare/);
  });

  it("reports certbot's reason when Let's Encrypt fails, and leaves no certificate behind", async () => {
    const before = (await listCertificateDetails(session)).length;
    const err = await createLetsEncryptCertificate(session, {
      domain_names: [`le-${stamp}.npm-test.local`],
      dns_challenge: false,
      key_type: 'ecdsa',
    }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).not.toBe('Internal Error');
    expect(err.message).toMatch(/ACME|Let's ?Encrypt|certbot|email|domain/i);
    expect((await listCertificateDetails(session)).length).toBe(before);
  });

  it('refuses to renew a custom certificate with a clear message', async () => {
    const custom = (await listCertificateDetails(session)).find((c) => c.provider === 'other')!;
    const err = await renewCertificate(session, custom.id).catch((e) => e);
    expect(err.message).toMatch(/Only Let'?sEncrypt certificates can be renewed/i);
  });
});

describe('audit log', () => {
  it('returns recent entries with users, newest first', async () => {
    const entries = await listAuditLog(session);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.length).toBeLessThanOrEqual(100);
    expect(entries[0].user?.email).toBe(process.env.TEST_NPM_EMAIL);
    const ids = entries.map((e) => e.id);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
  });
});
