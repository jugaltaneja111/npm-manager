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
