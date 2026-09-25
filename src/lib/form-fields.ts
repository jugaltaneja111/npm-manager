import { z } from 'zod';

import type { LetsEncryptInput } from '@/api/schemas';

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

/** Picker value meaning "request a new Let's Encrypt certificate when saving". */
export const NEW_CERTIFICATE = -1;

export const sslFormFields = {
  certificate_id: z.number().int().min(NEW_CERTIFICATE),
  ssl_forced: z.boolean(),
  http2_support: z.boolean(),
  hsts_enabled: z.boolean(),
  hsts_subdomains: z.boolean(),
  // Only used when certificate_id is NEW_CERTIFICATE.
  le_challenge: z.enum(['http', 'dns']),
  le_dns_provider: z.string(),
  le_dns_credentials: z.string(),
  le_propagation: z.string(),
};

export type SslFormValues = {
  certificate_id: number;
  ssl_forced: boolean;
  http2_support: boolean;
  hsts_enabled: boolean;
  hsts_subdomains: boolean;
};

type NewCertFields = {
  certificate_id: number;
  le_challenge: 'http' | 'dns';
  le_dns_provider: string;
  le_dns_credentials: string;
  le_propagation: string;
};

export const sslDefaults = (item?: Partial<SslFormValues>) => ({
  certificate_id: item?.certificate_id ?? 0,
  ssl_forced: item?.ssl_forced ?? false,
  http2_support: item?.http2_support ?? false,
  hsts_enabled: item?.hsts_enabled ?? false,
  hsts_subdomains: item?.hsts_subdomains ?? false,
  le_challenge: 'http' as 'http' | 'dns',
  le_dns_provider: '',
  le_dns_credentials: '',
  le_propagation: '',
});

/**
 * Extra rules for "new Let's Encrypt certificate": DNS provider + credentials for the DNS challenge,
 * wildcards only via DNS, and a sane propagation time. Attach with `.superRefine(newCertificateRules)`.
 */
export function newCertificateRules(
  v: NewCertFields & { domains: string[] },
  ctx: z.RefinementCtx,
) {
  if (v.certificate_id !== NEW_CERTIFICATE) return;
  const issue = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', message, path: [path] });
  if (v.le_challenge === 'dns') {
    if (!v.le_dns_provider) issue('le_dns_provider', 'Choose your DNS provider');
    if (!v.le_dns_credentials.trim()) issue('le_dns_credentials', 'Enter the provider credentials');
    const p = v.le_propagation.trim();
    if (p !== '' && !(/^\d+$/.test(p) && Number(p) <= 3600)) {
      issue('le_propagation', 'Seconds between 0 and 3600, or empty');
    }
  } else if (v.domains.some((d) => d.includes('*'))) {
    issue('le_challenge', 'Wildcard domains need the DNS challenge');
  }
}

/** The Let's Encrypt request for a host's domains, from the inline SSL fields. */
export function newCertificateRequest(v: NewCertFields, domains: string[]): LetsEncryptInput {
  const dns = v.le_challenge === 'dns';
  return {
    domain_names: domains,
    dns_challenge: dns,
    key_type: 'ecdsa',
    ...(dns && {
      dns_provider: v.le_dns_provider,
      dns_provider_credentials: v.le_dns_credentials,
      ...(v.le_propagation.trim() !== '' && { propagation_seconds: Number(v.le_propagation) }),
    }),
  };
}

export function sslPayload(v: SslFormValues): SslFormValues {
  if (v.certificate_id === NEW_CERTIFICATE) {
    // The form must request the certificate first and put its id here (see useCertificateResolver).
    throw new Error('New certificate was not requested before saving');
  }
  const ssl = v.certificate_id > 0;
  return {
    certificate_id: v.certificate_id,
    ssl_forced: ssl && v.ssl_forced,
    http2_support: ssl && v.http2_support,
    hsts_enabled: ssl && v.hsts_enabled,
    hsts_subdomains: ssl && v.hsts_enabled && v.hsts_subdomains,
  };
}
