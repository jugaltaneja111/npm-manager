import { z } from 'zod';

// Shapes verified against NPM 2.15.1 (see docs/npm-api.md). Objects strip unknown keys so newer
// NPM versions adding fields don't break validation.

export const healthSchema = z.object({
  status: z.string(),
  setup: z.boolean(),
  version: z.object({ major: z.number(), minor: z.number(), revision: z.number() }),
});
export type Health = z.infer<typeof healthSchema>;

export const tokenSchema = z.object({ token: z.string().min(1), expires: z.string() });
export type TokenResponse = z.infer<typeof tokenSchema>;

export const loginResponseSchema = z.union([
  tokenSchema,
  z.object({ requires_2fa: z.literal(true), challenge_token: z.string().min(1) }),
]);

export const errorBodySchema = z.object({
  error: z.object({ code: z.number().optional(), message: z.string() }),
  // NPM attaches the underlying error (e.g. certbot output) here; "message" is then just "Internal Error".
  debug: z.object({ stack: z.array(z.string()).optional() }).optional(),
});

export const hostReportSchema = z.object({
  proxy: z.number(),
  redirection: z.number(),
  stream: z.number(),
  dead: z.number(),
});
export type HostReport = z.infer<typeof hostReportSchema>;

const hostMetaSchema = z
  .object({
    nginx_online: z.boolean().optional(),
    nginx_err: z.string().nullable().optional(),
  })
  .catch({});

/** Fields shared by proxy, redirection, 404 hosts and streams. Full per-resource schemas come in Phase 3. */
export const hostSummarySchema = z.object({
  id: z.number(),
  enabled: z.boolean(),
  domain_names: z.array(z.string()).optional(),
  /** Streams have a port instead of domains. */
  incoming_port: z.number().optional(),
  certificate_id: z.union([z.number(), z.string()]).optional(),
  meta: hostMetaSchema.optional(),
});
export type HostSummary = z.infer<typeof hostSummarySchema>;

export const certificateSchema = z.object({
  id: z.number(),
  provider: z.string(),
  nice_name: z.string(),
  domain_names: z.array(z.string()),
  expires_on: z.string().nullable().optional(),
});
export type Certificate = z.infer<typeof certificateSchema>;

// ---- Proxy hosts (Phase 3) ----

export const forwardSchemeSchema = z.enum(['http', 'https']);

export const locationSchema = z.object({
  id: z.number().nullable().optional(),
  path: z.string(),
  forward_scheme: forwardSchemeSchema,
  forward_host: z.string(),
  forward_port: z.number(),
  forward_path: z.string().optional(),
  advanced_config: z.string().optional(),
  /** Per-path access list, NPM 2.16+. 2.15 rejects the key, so it's only sent when set. */
  access_list_id: z.number().optional(),
});
export type Location = z.infer<typeof locationSchema>;

export const accessListSummarySchema = z.object({
  id: z.number(),
  name: z.string(),
  proxy_host_count: z.number().optional(),
});
export type AccessListSummary = z.infer<typeof accessListSummarySchema>;

/** Expanded relations. NPM returns null when unset; certificate meta (private keys!) is stripped. */
const expandedCertificateSchema = certificateSchema.nullable().optional();
const expandedAccessListSchema = accessListSummarySchema.nullable().optional();

export const proxyHostSchema = z.object({
  id: z.number(),
  created_on: z.string(),
  modified_on: z.string(),
  domain_names: z.array(z.string()),
  forward_scheme: forwardSchemeSchema,
  forward_host: z.string(),
  forward_port: z.number(),
  access_list_id: z.number(),
  certificate_id: z.number(),
  ssl_forced: z.boolean(),
  caching_enabled: z.boolean(),
  block_exploits: z.boolean(),
  advanced_config: z.string(),
  allow_websocket_upgrade: z.boolean(),
  http2_support: z.boolean(),
  hsts_enabled: z.boolean(),
  hsts_subdomains: z.boolean(),
  trust_forwarded_proto: z.boolean().optional(),
  enabled: z.boolean(),
  locations: z
    .array(locationSchema)
    .nullable()
    .transform((l) => l ?? []),
  meta: hostMetaSchema.optional(),
  certificate: expandedCertificateSchema,
  access_list: expandedAccessListSchema,
});
export type ProxyHost = z.infer<typeof proxyHostSchema>;

/** Body for POST / PUT. NPM rejects unknown keys (additionalProperties: false). */
export type ProxyHostInput = {
  domain_names: string[];
  forward_scheme: 'http' | 'https';
  forward_host: string;
  forward_port: number;
  certificate_id: number;
  ssl_forced: boolean;
  hsts_enabled: boolean;
  hsts_subdomains: boolean;
  trust_forwarded_proto: boolean;
  http2_support: boolean;
  block_exploits: boolean;
  caching_enabled: boolean;
  allow_websocket_upgrade: boolean;
  access_list_id: number;
  advanced_config: string;
  locations: Omit<Location, 'id'>[];
  meta?: Record<string, unknown>;
  enabled?: boolean;
};

// ---- Phase 4 resources ----

/** Fields every "web" host type (proxy, redirection, 404) has for SSL. */
export type SslInput = {
  certificate_id: number;
  ssl_forced: boolean;
  hsts_enabled: boolean;
  hsts_subdomains: boolean;
  http2_support: boolean;
};

export const redirectionHostSchema = z.object({
  id: z.number(),
  created_on: z.string(),
  modified_on: z.string(),
  domain_names: z.array(z.string()),
  forward_http_code: z.number(),
  forward_scheme: z.enum(['auto', 'http', 'https']),
  forward_domain_name: z.string(),
  preserve_path: z.boolean(),
  certificate_id: z.number(),
  ssl_forced: z.boolean(),
  hsts_enabled: z.boolean(),
  hsts_subdomains: z.boolean(),
  http2_support: z.boolean(),
  block_exploits: z.boolean(),
  advanced_config: z.string(),
  enabled: z.boolean(),
  meta: hostMetaSchema.optional(),
  certificate: expandedCertificateSchema,
});
export type RedirectionHost = z.infer<typeof redirectionHostSchema>;
export type RedirectionHostInput = SslInput & {
  domain_names: string[];
  forward_http_code: number;
  forward_scheme: 'auto' | 'http' | 'https';
  forward_domain_name: string;
  preserve_path: boolean;
  block_exploits: boolean;
  advanced_config: string;
};

export const deadHostSchema = z.object({
  id: z.number(),
  created_on: z.string(),
  modified_on: z.string(),
  domain_names: z.array(z.string()),
  certificate_id: z.number(),
  ssl_forced: z.boolean(),
  hsts_enabled: z.boolean(),
  hsts_subdomains: z.boolean(),
  http2_support: z.boolean(),
  advanced_config: z.string(),
  enabled: z.boolean(),
  meta: hostMetaSchema.optional(),
  certificate: expandedCertificateSchema,
});
export type DeadHost = z.infer<typeof deadHostSchema>;
export type DeadHostInput = SslInput & { domain_names: string[]; advanced_config: string };

export const streamSchema = z.object({
  id: z.number(),
  created_on: z.string(),
  modified_on: z.string(),
  incoming_port: z.number(),
  forwarding_host: z.string(),
  forwarding_port: z.number(),
  tcp_forwarding: z.boolean(),
  udp_forwarding: z.boolean(),
  certificate_id: z.number().optional().default(0),
  enabled: z.boolean(),
  meta: hostMetaSchema.optional(),
  certificate: expandedCertificateSchema,
});
export type Stream = z.infer<typeof streamSchema>;
export type StreamInput = {
  incoming_port: number;
  forwarding_host: string;
  forwarding_port: number;
  tcp_forwarding: boolean;
  udp_forwarding: boolean;
  certificate_id: number;
};

/** Certificate with the non-secret bits of `meta`. Never add certificate / certificate_key here. */
export const certificateDetailSchema = certificateSchema.extend({
  created_on: z.string(),
  meta: z
    .object({
      dns_challenge: z.boolean().optional(),
      dns_provider: z.string().optional(),
      key_type: z.string().optional(),
      propagation_seconds: z.number().optional(),
    })
    .catch({})
    .optional(),
});
export type CertificateDetail = z.infer<typeof certificateDetailSchema>;

export const dnsProviderSchema = z.object({
  id: z.string(),
  name: z.string(),
  credentials: z.string(),
});
export type DnsProvider = z.infer<typeof dnsProviderSchema>;

export type LetsEncryptInput = {
  domain_names: string[];
  dns_challenge: boolean;
  dns_provider?: string;
  dns_provider_credentials?: string;
  propagation_seconds?: number;
  key_type: 'rsa' | 'ecdsa';
};

export const accessListSchema = z.object({
  id: z.number(),
  created_on: z.string(),
  name: z.string(),
  satisfy_any: z.boolean(),
  pass_auth: z.boolean(),
  proxy_host_count: z.number().optional().default(0),
  // Passwords come back empty with a masked `hint`; sending "" on update keeps the old one.
  items: z
    .array(z.object({ username: z.string(), hint: z.string().optional() }))
    .optional()
    .default([]),
  clients: z
    .array(z.object({ address: z.string(), directive: z.enum(['allow', 'deny']) }))
    .optional()
    .default([]),
});
export type AccessList = z.infer<typeof accessListSchema>;
export type AccessListInput = {
  name: string;
  satisfy_any: boolean;
  pass_auth: boolean;
  items: { username: string; password: string }[];
  clients: { address: string; directive: 'allow' | 'deny' }[];
};

export const auditLogEntrySchema = z.object({
  id: z.number(),
  created_on: z.string(),
  user_id: z.number(),
  object_type: z.string(),
  object_id: z.number(),
  action: z.string(),
  meta: z.record(z.string(), z.unknown()).catch({}),
  user: z
    .object({ name: z.string(), email: z.string(), is_deleted: z.boolean().optional() })
    .nullable()
    .optional(),
});
export type AuditLogEntry = z.infer<typeof auditLogEntrySchema>;
