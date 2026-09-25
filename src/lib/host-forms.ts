import { z } from 'zod';

import type {
  DeadHost,
  DeadHostInput,
  RedirectionHost,
  RedirectionHostInput,
  Stream,
  StreamInput,
} from '@/api/schemas';

import {
  domainsField,
  newCertificateRules,
  portField,
  sslDefaults,
  sslFormFields,
  sslPayload,
} from './form-fields';
import type { FilterAccessors } from './resource-filter';

// ---- Redirection hosts ----

export const HTTP_CODES = [
  { value: 300, label: '300 Multiple choices' },
  { value: 301, label: '301 Moved permanently' },
  { value: 302, label: '302 Found (temporary)' },
  { value: 303, label: '303 See other' },
  { value: 307, label: '307 Temporary redirect' },
  { value: 308, label: '308 Permanent redirect' },
];

export const redirectionFormSchema = z
  .object({
    domains: domainsField,
    forward_scheme: z.enum(['auto', 'http', 'https']),
    forward_domain_name: z.string().trim().min(1, 'Enter where to redirect to'),
    forward_http_code: z.number().int().min(300).max(308),
    preserve_path: z.boolean(),
    block_exploits: z.boolean(),
    advanced_config: z.string(),
    ...sslFormFields,
  })
  .superRefine(newCertificateRules);
export type RedirectionFormInput = z.input<typeof redirectionFormSchema>;
export type RedirectionFormOutput = z.output<typeof redirectionFormSchema>;

export const redirectionDefaults = (h?: RedirectionHost): RedirectionFormInput => ({
  domains: h?.domain_names.join('\n') ?? '',
  forward_scheme: h?.forward_scheme ?? 'auto',
  forward_domain_name: h?.forward_domain_name ?? '',
  forward_http_code: h?.forward_http_code ?? 301,
  preserve_path: h?.preserve_path ?? true,
  block_exploits: h?.block_exploits ?? false,
  advanced_config: h?.advanced_config ?? '',
  ...sslDefaults(h),
});

export const redirectionPayload = (v: RedirectionFormOutput): RedirectionHostInput => ({
  domain_names: v.domains,
  forward_scheme: v.forward_scheme,
  forward_domain_name: v.forward_domain_name,
  forward_http_code: v.forward_http_code,
  preserve_path: v.preserve_path,
  block_exploits: v.block_exploits,
  advanced_config: v.advanced_config,
  ...sslPayload(v),
});

export const redirectionTarget = (h: RedirectionHost) =>
  `${h.forward_http_code} → ${h.forward_scheme === 'auto' ? '' : `${h.forward_scheme}://`}${h.forward_domain_name}`;

export const redirectionAccessors: FilterAccessors<RedirectionHost> = {
  searchText: (h) => `${h.domain_names.join(' ')} ${h.forward_domain_name}`,
  sortKey: (h) => h.domain_names[0] ?? '',
  enabled: (h) => h.enabled,
  hasSsl: (h) => h.certificate_id > 0,
};

// ---- 404 hosts ----

export const deadHostFormSchema = z
  .object({
    domains: domainsField,
    advanced_config: z.string(),
    ...sslFormFields,
  })
  .superRefine(newCertificateRules);
export type DeadHostFormInput = z.input<typeof deadHostFormSchema>;
export type DeadHostFormOutput = z.output<typeof deadHostFormSchema>;

export const deadHostDefaults = (h?: DeadHost): DeadHostFormInput => ({
  domains: h?.domain_names.join('\n') ?? '',
  advanced_config: h?.advanced_config ?? '',
  ...sslDefaults(h),
});

export const deadHostPayload = (v: DeadHostFormOutput): DeadHostInput => ({
  domain_names: v.domains,
  advanced_config: v.advanced_config,
  ...sslPayload(v),
});

export const deadHostAccessors: FilterAccessors<DeadHost> = {
  searchText: (h) => h.domain_names.join(' '),
  sortKey: (h) => h.domain_names[0] ?? '',
  enabled: (h) => h.enabled,
  hasSsl: (h) => h.certificate_id > 0,
};

// ---- Streams ----

export const streamFormSchema = z
  .object({
    incoming_port: portField,
    forwarding_host: z
      .string()
      .trim()
      .min(1, 'Enter the forward host or IP')
      .refine((h) => !/[\s/]/.test(h), 'Host only: no spaces, scheme or path'),
    forwarding_port: portField,
    tcp_forwarding: z.boolean(),
    udp_forwarding: z.boolean(),
    certificate_id: z.number().int().min(0),
  })
  .refine((v) => v.tcp_forwarding || v.udp_forwarding, {
    message: 'Turn on TCP, UDP or both',
    path: ['udp_forwarding'],
  })
  .refine((v) => v.certificate_id === 0 || v.tcp_forwarding, {
    message: 'TLS termination needs TCP forwarding',
    path: ['certificate_id'],
  });
export type StreamFormInput = z.input<typeof streamFormSchema>;
export type StreamFormOutput = z.output<typeof streamFormSchema>;

export const streamDefaults = (s?: Stream): StreamFormInput => ({
  incoming_port: s ? String(s.incoming_port) : '',
  forwarding_host: s?.forwarding_host ?? '',
  forwarding_port: s ? String(s.forwarding_port) : '',
  tcp_forwarding: s?.tcp_forwarding ?? true,
  udp_forwarding: s?.udp_forwarding ?? false,
  certificate_id: s?.certificate_id ?? 0,
});

export const streamPayload = (v: StreamFormOutput): StreamInput => ({
  incoming_port: Number(v.incoming_port),
  forwarding_host: v.forwarding_host,
  forwarding_port: Number(v.forwarding_port),
  tcp_forwarding: v.tcp_forwarding,
  udp_forwarding: v.udp_forwarding,
  certificate_id: v.certificate_id,
});

export const streamProtocols = (s: Stream) =>
  [s.tcp_forwarding && 'TCP', s.udp_forwarding && 'UDP'].filter(Boolean).join('+');

export const streamAccessors: FilterAccessors<Stream> = {
  searchText: (s) => `${s.incoming_port} ${s.forwarding_host}:${s.forwarding_port}`,
  sortKey: (s) => String(s.incoming_port).padStart(5, '0'),
  enabled: (s) => s.enabled,
};
