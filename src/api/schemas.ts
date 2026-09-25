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
