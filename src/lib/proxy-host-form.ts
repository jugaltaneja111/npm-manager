import { z } from 'zod';

import type { ProxyHost, ProxyHostInput } from '@/api/schemas';

import {
  domainsField,
  newCertificateRules,
  portField,
  sslDefaults,
  sslFormFields,
  sslPayload,
} from './form-fields';
import {
  filterAndSort,
  type FilterAccessors,
  type SslFilter,
  type StatusFilter,
} from './resource-filter';

export { parseDomains } from './form-fields';

export const locationFormSchema = z.object({
  path: z.string().trim().min(1, 'Enter a path, e.g. /api'),
  forward_scheme: z.enum(['http', 'https']),
  /** Host with an optional path, as in NPM's web form: `10.0.0.1/path/`. */
  forward_host: z
    .string()
    .trim()
    .min(1, 'Enter a host')
    .refine((v) => !v.startsWith('/'), {
      message: 'Start with the host, e.g. 10.0.0.1/path/',
    }),
  forward_port: portField,
  advanced_config: z.string(),
  access_list_id: z.number().int().min(0),
});

export const proxyHostFormSchema = z
  .object({
    /** One domain per line (commas and spaces also split). */
    domains: domainsField,
    forward_scheme: z.enum(['http', 'https']),
    forward_host: z.string().trim().min(1, 'Enter the forward host or IP').max(255),
    forward_port: portField,
    ...sslFormFields,
    access_list_id: z.number().int().min(0),
    trust_forwarded_proto: z.boolean(),
    block_exploits: z.boolean(),
    caching_enabled: z.boolean(),
    allow_websocket_upgrade: z.boolean(),
    advanced_config: z.string(),
    locations: z.array(locationFormSchema),
  })
  .superRefine(newCertificateRules);

export type ProxyHostFormInput = z.input<typeof proxyHostFormSchema>;
export type ProxyHostFormOutput = z.output<typeof proxyHostFormSchema>;

export const emptyLocation = (): ProxyHostFormInput['locations'][number] => ({
  path: '',
  forward_scheme: 'http',
  forward_host: '',
  forward_port: '80',
  advanced_config: '',
  access_list_id: 0,
});

/** Defaults match NPM's own "Add Proxy Host" dialog. */
export function formDefaults(host?: ProxyHost): ProxyHostFormInput {
  if (!host) {
    return {
      domains: '',
      forward_scheme: 'http',
      forward_host: '',
      forward_port: '',
      ...sslDefaults(),
      access_list_id: 0,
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
    ...sslDefaults(host),
    access_list_id: host.access_list_id,
    trust_forwarded_proto: host.trust_forwarded_proto ?? false,
    block_exploits: host.block_exploits,
    caching_enabled: host.caching_enabled,
    allow_websocket_upgrade: host.allow_websocket_upgrade,
    advanced_config: host.advanced_config,
    locations: host.locations.map((l) => ({
      path: l.path,
      forward_scheme: l.forward_scheme,
      forward_host: l.forward_host + (l.forward_path ?? ''),
      forward_port: String(l.forward_port),
      advanced_config: l.advanced_config ?? '',
      access_list_id: l.access_list_id ?? 0,
    })),
  };
}

/** Form values → API body. SSL-only options are switched off when no certificate is chosen, as NPM's UI does. */
export function toPayload(v: ProxyHostFormOutput): ProxyHostInput {
  return {
    domain_names: v.domains,
    forward_scheme: v.forward_scheme,
    forward_host: v.forward_host,
    forward_port: Number(v.forward_port),
    ...sslPayload(v),
    access_list_id: v.access_list_id,
    trust_forwarded_proto: v.trust_forwarded_proto,
    block_exploits: v.block_exploits,
    caching_enabled: v.caching_enabled,
    allow_websocket_upgrade: v.allow_websocket_upgrade,
    advanced_config: v.advanced_config,
    locations: v.locations.map((l) => {
      const [forward_host, forward_path] = splitHostPath(l.forward_host);
      return {
        path: l.path,
        forward_scheme: l.forward_scheme,
        forward_host,
        forward_port: Number(l.forward_port),
        ...(forward_path ? { forward_path } : {}),
        ...(l.advanced_config ? { advanced_config: l.advanced_config } : {}),
        // Omitted when 0: NPM 2.15 rejects the key, and on 2.16 leaving it out means "none".
        ...(l.access_list_id > 0 ? { access_list_id: l.access_list_id } : {}),
      };
    }),
  };
}

/** `10.0.0.1/path/` → ['10.0.0.1', '/path/'] (NPM's API keeps them apart). */
export function splitHostPath(value: string): [string, string] {
  const slash = value.indexOf('/');
  return slash < 0 ? [value, ''] : [value.slice(0, slash), value.slice(slash)];
}

export type { SslFilter, StatusFilter } from './resource-filter';

export const proxyHostAccessors: FilterAccessors<ProxyHost> = {
  searchText: (h) => `${h.domain_names.join(' ')} ${h.forward_host}:${h.forward_port}`,
  sortKey: (h) => h.domain_names[0] ?? '',
  enabled: (h) => h.enabled,
  hasSsl: (h) => h.certificate_id > 0,
};

export function filterProxyHosts(
  hosts: ProxyHost[],
  opts: { search: string; status: StatusFilter; ssl: SslFilter },
): ProxyHost[] {
  return filterAndSort(hosts, proxyHostAccessors, opts);
}

/** Sorted like NPM's own list: by first domain name. */
export const sortProxyHosts = (hosts: ProxyHost[]) =>
  filterAndSort(hosts, proxyHostAccessors, { search: '', status: 'all', ssl: 'all' });

export const hostTitle = (h: ProxyHost) => h.domain_names[0] ?? `Host #${h.id}`;
export const hostTarget = (h: ProxyHost) =>
  `${h.forward_scheme}://${h.forward_host}:${h.forward_port}`;
