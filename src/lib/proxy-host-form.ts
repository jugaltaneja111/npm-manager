import { z } from 'zod';

import type { ProxyHost, ProxyHostInput } from '@/api/schemas';

// Mirrors NPM 2.15's domain pattern (backend/schema/common.json) so errors show before submit.
const DOMAIN_RE = /^[^&| @!#%^();:/\\}{=+?<>,~`'"]+$/;
const PORT_RE = /^\d{1,5}$/;

const portField = z
  .string()
  .trim()
  .regex(PORT_RE, 'Port must be a number')
  .refine((p) => Number(p) >= 1 && Number(p) <= 65535, 'Port must be 1–65535');

export const locationFormSchema = z.object({
  path: z.string().trim().min(1, 'Enter a path, e.g. /api'),
  forward_scheme: z.enum(['http', 'https']),
  forward_host: z.string().trim().min(1, 'Enter a host'),
  forward_port: portField,
  forward_path: z.string(),
  advanced_config: z.string(),
});

export const proxyHostFormSchema = z.object({
  /** One domain per line (commas and spaces also split). */
  domains: z
    .string()
    .transform(parseDomains)
    .pipe(
      z
        .array(z.string().regex(DOMAIN_RE, 'Invalid character in a domain name'))
        .min(1, 'Add at least one domain name')
        .max(100, 'NPM allows at most 100 domain names')
        .refine((d) => new Set(d).size === d.length, 'Domain names must be unique'),
    ),
  forward_scheme: z.enum(['http', 'https']),
  forward_host: z.string().trim().min(1, 'Enter the forward host or IP').max(255),
  forward_port: portField,
  certificate_id: z.number().int().min(0),
  access_list_id: z.number().int().min(0),
  ssl_forced: z.boolean(),
  http2_support: z.boolean(),
  hsts_enabled: z.boolean(),
  hsts_subdomains: z.boolean(),
  trust_forwarded_proto: z.boolean(),
  block_exploits: z.boolean(),
  caching_enabled: z.boolean(),
  allow_websocket_upgrade: z.boolean(),
  advanced_config: z.string(),
  locations: z.array(locationFormSchema),
});

export type ProxyHostFormInput = z.input<typeof proxyHostFormSchema>;
export type ProxyHostFormOutput = z.output<typeof proxyHostFormSchema>;

export function parseDomains(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

export const emptyLocation = (): ProxyHostFormInput['locations'][number] => ({
  path: '',
  forward_scheme: 'http',
  forward_host: '',
  forward_port: '80',
  forward_path: '',
  advanced_config: '',
});

/** Defaults match NPM's own "Add Proxy Host" dialog. */
export function formDefaults(host?: ProxyHost): ProxyHostFormInput {
  if (!host) {
    return {
      domains: '',
      forward_scheme: 'http',
      forward_host: '',
      forward_port: '',
      certificate_id: 0,
      access_list_id: 0,
      ssl_forced: false,
      http2_support: false,
      hsts_enabled: false,
      hsts_subdomains: false,
      trust_forwarded_proto: false,
      block_exploits: false,
      caching_enabled: false,
      allow_websocket_upgrade: false,
      advanced_config: '',
      locations: [],
    };
  }
  return {
    domains: host.domain_names.join('\n'),
    forward_scheme: host.forward_scheme,
    forward_host: host.forward_host,
    forward_port: String(host.forward_port),
    certificate_id: host.certificate_id,
    access_list_id: host.access_list_id,
    ssl_forced: host.ssl_forced,
    http2_support: host.http2_support,
    hsts_enabled: host.hsts_enabled,
    hsts_subdomains: host.hsts_subdomains,
    trust_forwarded_proto: host.trust_forwarded_proto ?? false,
    block_exploits: host.block_exploits,
    caching_enabled: host.caching_enabled,
    allow_websocket_upgrade: host.allow_websocket_upgrade,
    advanced_config: host.advanced_config,
    locations: host.locations.map((l) => ({
      path: l.path,
      forward_scheme: l.forward_scheme,
      forward_host: l.forward_host,
      forward_port: String(l.forward_port),
      forward_path: l.forward_path ?? '',
      advanced_config: l.advanced_config ?? '',
    })),
  };
}

/** Form values → API body. SSL-only options are switched off when no certificate is chosen, as NPM's UI does. */
export function toPayload(v: ProxyHostFormOutput): ProxyHostInput {
  const ssl = v.certificate_id > 0;
  return {
    domain_names: v.domains,
    forward_scheme: v.forward_scheme,
    forward_host: v.forward_host,
    forward_port: Number(v.forward_port),
    certificate_id: v.certificate_id,
    access_list_id: v.access_list_id,
    ssl_forced: ssl && v.ssl_forced,
    http2_support: ssl && v.http2_support,
    hsts_enabled: ssl && v.hsts_enabled,
    hsts_subdomains: ssl && v.hsts_enabled && v.hsts_subdomains,
    trust_forwarded_proto: v.trust_forwarded_proto,
    block_exploits: v.block_exploits,
    caching_enabled: v.caching_enabled,
    allow_websocket_upgrade: v.allow_websocket_upgrade,
    advanced_config: v.advanced_config,
    locations: v.locations.map((l) => ({
      path: l.path,
      forward_scheme: l.forward_scheme,
      forward_host: l.forward_host,
      forward_port: Number(l.forward_port),
      ...(l.forward_path.trim() ? { forward_path: l.forward_path.trim() } : {}),
      ...(l.advanced_config ? { advanced_config: l.advanced_config } : {}),
    })),
  };
}

export type StatusFilter = 'all' | 'enabled' | 'disabled';
export type SslFilter = 'all' | 'ssl' | 'none';

export function filterProxyHosts(
  hosts: ProxyHost[],
  { search, status, ssl }: { search: string; status: StatusFilter; ssl: SslFilter },
): ProxyHost[] {
  const q = search.trim().toLowerCase();
  return hosts.filter((h) => {
    if (status === 'enabled' && !h.enabled) return false;
    if (status === 'disabled' && h.enabled) return false;
    if (ssl === 'ssl' && h.certificate_id === 0) return false;
    if (ssl === 'none' && h.certificate_id !== 0) return false;
    if (!q) return true;
    return (
      h.domain_names.some((d) => d.toLowerCase().includes(q)) ||
      `${h.forward_host}:${h.forward_port}`.toLowerCase().includes(q)
    );
  });
}

/** Sorted like NPM's own list: by first domain name. */
export const sortProxyHosts = (hosts: ProxyHost[]) =>
  [...hosts].sort((a, b) => (a.domain_names[0] ?? '').localeCompare(b.domain_names[0] ?? ''));
