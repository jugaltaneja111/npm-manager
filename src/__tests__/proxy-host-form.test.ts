import type { ProxyHost } from '@/api/schemas';
import {
  filterProxyHosts,
  formDefaults,
  parseDomains,
  proxyHostFormSchema,
  sortProxyHosts,
  toPayload,
} from '@/lib/proxy-host-form';

import { makeHost } from './fixtures/proxy-host';

const parse = (over: Partial<ReturnType<typeof formDefaults>> = {}) =>
  proxyHostFormSchema.safeParse({
    ...formDefaults(),
    domains: 'a.example.com',
    forward_host: 'h',
    forward_port: '80',
    ...over,
  });

describe('parseDomains', () => {
  it('splits on newlines, commas and spaces, lower-cases and drops blanks', () => {
    expect(parseDomains(' A.example.com,\nb.example.com  c.example.com\n\n')).toEqual([
      'a.example.com',
      'b.example.com',
      'c.example.com',
    ]);
  });
});

describe('proxyHostFormSchema', () => {
  it('accepts a minimal valid host', () => {
    expect(parse().success).toBe(true);
  });

  it.each([
    [{ domains: '' }, 'Add at least one domain name'],
    [{ domains: 'bad/domain.com' }, 'Invalid character in a domain name'],
    [{ domains: 'a.com\na.com' }, 'Domain names must be unique'],
    [{ forward_host: ' ' }, 'Enter the forward host or IP'],
    [{ forward_port: 'abc' }, 'Port must be a number'],
    [{ forward_port: '70000' }, 'Port must be 1–65535'],
  ])('rejects %p', (over, message) => {
    const r = parse(over);
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message)).toContain(message);
  });

  it('allows wildcard domains', () => {
    expect(parse({ domains: '*.example.com' }).success).toBe(true);
  });
});

describe('toPayload', () => {
  it('keeps a per-path access list (NPM 2.16) and omits it when none, for NPM 2.15', () => {
    const host = makeHost({
      locations: [
        {
          path: '/admin',
          forward_scheme: 'http',
          forward_host: 'a',
          forward_port: 80,
          access_list_id: 3,
        },
        {
          path: '/open',
          forward_scheme: 'http',
          forward_host: 'b',
          forward_port: 80,
          access_list_id: 0,
        },
        { path: '/old', forward_scheme: 'http', forward_host: 'c', forward_port: 80 },
      ],
    });
    const [admin, open, old] = toPayload(proxyHostFormSchema.parse(formDefaults(host))).locations;
    expect(admin).toMatchObject({ path: '/admin', access_list_id: 3 });
    expect(open).not.toHaveProperty('access_list_id');
    expect(old).not.toHaveProperty('access_list_id');
  });

  it('round-trips a host through the form unchanged', () => {
    const host = makeHost({
      domain_names: ['a.example.com', 'b.example.com'],
      certificate_id: 2,
      ssl_forced: true,
      http2_support: true,
      hsts_enabled: true,
      hsts_subdomains: true,
      access_list_id: 1,
      advanced_config: 'client_max_body_size 100m;',
      locations: [
        {
          id: 7,
          path: '/api',
          forward_scheme: 'https',
          forward_host: 'api',
          forward_port: 443,
          forward_path: '/v1',
        },
      ],
    });
    const parsed = proxyHostFormSchema.parse(formDefaults(host));
    expect(toPayload(parsed)).toEqual({
      domain_names: ['a.example.com', 'b.example.com'],
      forward_scheme: 'http',
      forward_host: '192.168.0.50',
      forward_port: 8080,
      certificate_id: 2,
      access_list_id: 1,
      ssl_forced: true,
      http2_support: true,
      hsts_enabled: true,
      hsts_subdomains: true,
      trust_forwarded_proto: false,
      block_exploits: true,
      caching_enabled: false,
      allow_websocket_upgrade: true,
      advanced_config: 'client_max_body_size 100m;',
      locations: [
        {
          path: '/api',
          forward_scheme: 'https',
          forward_host: 'api',
          forward_port: 443,
          forward_path: '/v1',
        },
      ],
    });
  });

  it('switches SSL options off without a certificate, and HSTS subdomains without HSTS', () => {
    const noCert = toPayload(
      proxyHostFormSchema.parse({
        ...formDefaults(makeHost({ ssl_forced: true, hsts_enabled: true })),
      }),
    );
    expect(noCert).toMatchObject({
      ssl_forced: false,
      hsts_enabled: false,
      hsts_subdomains: false,
    });

    const noHsts = toPayload(
      proxyHostFormSchema.parse(
        formDefaults(makeHost({ certificate_id: 1, hsts_enabled: false, hsts_subdomains: true })),
      ),
    );
    expect(noHsts.hsts_subdomains).toBe(false);
  });
});

describe('filterProxyHosts / sortProxyHosts', () => {
  const hosts = [
    makeHost({ id: 1, domain_names: ['zeta.example.com'], enabled: true, certificate_id: 1 }),
    makeHost({
      id: 2,
      domain_names: ['alpha.example.com'],
      enabled: false,
      forward_host: 'grafana',
    }),
    makeHost({ id: 3, domain_names: ['beta.example.com'], enabled: true }),
  ];
  const ids = (h: ProxyHost[]) => h.map((x) => x.id);
  const f = (o: Partial<Parameters<typeof filterProxyHosts>[1]>) =>
    ids(filterProxyHosts(hosts, { search: '', status: 'all', ssl: 'all', ...o }));

  it('filters by status, SSL and search (domain or target)', () => {
    expect(f({ status: 'enabled' })).toEqual([3, 1]); // beta, zeta: results are sorted
    expect(f({ status: 'disabled' })).toEqual([2]);
    expect(f({ ssl: 'ssl' })).toEqual([1]);
    expect(f({ ssl: 'none' })).toEqual([2, 3]);
    expect(f({ search: 'BETA' })).toEqual([3]);
    expect(f({ search: 'grafana:8080' })).toEqual([2]);
  });

  it('sorts by first domain', () => {
    expect(ids(sortProxyHosts(hosts))).toEqual([2, 3, 1]);
  });
});
