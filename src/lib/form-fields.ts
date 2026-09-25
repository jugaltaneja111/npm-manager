import { z } from 'zod';

// Mirrors NPM 2.15's domain pattern (backend/schema/common.json) so errors show before submit.
const DOMAIN_RE = /^[^&| @!#%^();:/\\}{=+?<>,~`'"]+$/;

export function parseDomains(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

/** Multiline text → validated array of unique domain names. */
export const domainsField = z
  .string()
  .transform(parseDomains)
  .pipe(
    z
      .array(z.string().regex(DOMAIN_RE, 'Invalid character in a domain name'))
      .min(1, 'Add at least one domain name')
      .max(100, 'NPM allows at most 100 domain names')
      .refine((d) => new Set(d).size === d.length, 'Domain names must be unique'),
  );

export const portField = z
  .string()
  .trim()
  .regex(/^\d{1,5}$/, 'Port must be a number')
  .refine((p) => Number(p) >= 1 && Number(p) <= 65535, 'Port must be 1–65535');

export const sslFormFields = {
  certificate_id: z.number().int().min(0),
  ssl_forced: z.boolean(),
  http2_support: z.boolean(),
  hsts_enabled: z.boolean(),
  hsts_subdomains: z.boolean(),
};

export type SslFormValues = {
  certificate_id: number;
  ssl_forced: boolean;
  http2_support: boolean;
  hsts_enabled: boolean;
  hsts_subdomains: boolean;
};

export const sslDefaults = (item?: Partial<SslFormValues>): SslFormValues => ({
  certificate_id: item?.certificate_id ?? 0,
  ssl_forced: item?.ssl_forced ?? false,
  http2_support: item?.http2_support ?? false,
  hsts_enabled: item?.hsts_enabled ?? false,
  hsts_subdomains: item?.hsts_subdomains ?? false,
});

/** SSL-only options are switched off without a certificate, as NPM's own UI does. */
export function sslPayload(v: SslFormValues): SslFormValues {
  const ssl = v.certificate_id > 0;
  return {
    certificate_id: v.certificate_id,
    ssl_forced: ssl && v.ssl_forced,
    http2_support: ssl && v.http2_support,
    hsts_enabled: ssl && v.hsts_enabled,
    hsts_subdomains: ssl && v.hsts_enabled && v.hsts_subdomains,
  };
}
