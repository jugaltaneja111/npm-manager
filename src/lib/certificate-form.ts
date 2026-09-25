import { z } from 'zod';

import type { CertificateDetail, LetsEncryptInput } from '@/api/schemas';

import { daysUntil, parseNpmDate } from './dates';
import { domainsField } from './form-fields';
import type { FilterAccessors } from './resource-filter';

export const letsEncryptFormSchema = z
  .object({
    domains: domainsField,
    challenge: z.enum(['http', 'dns']),
    dns_provider: z.string(),
    dns_provider_credentials: z.string(),
    propagation_seconds: z
      .string()
      .trim()
      .refine(
        (s) => s === '' || (/^\d+$/.test(s) && Number(s) <= 3600),
        'Seconds between 0 and 3600, or empty',
      ),
    key_type: z.enum(['rsa', 'ecdsa']),
  })
  .refine((v) => v.challenge === 'http' || v.dns_provider !== '', {
    message: 'Choose your DNS provider',
    path: ['dns_provider'],
  })
  .refine((v) => v.challenge === 'http' || v.dns_provider_credentials.trim() !== '', {
    message: 'Enter the provider credentials',
    path: ['dns_provider_credentials'],
  })
  .refine((v) => v.challenge === 'dns' || !v.domains.some((d) => d.includes('*')), {
    message: 'Wildcard domains need the DNS challenge',
    path: ['domains'],
  });
export type LetsEncryptFormInput = z.input<typeof letsEncryptFormSchema>;
export type LetsEncryptFormOutput = z.output<typeof letsEncryptFormSchema>;

export const letsEncryptDefaults = (): LetsEncryptFormInput => ({
  domains: '',
  challenge: 'http',
  dns_provider: '',
  dns_provider_credentials: '',
  propagation_seconds: '',
  key_type: 'ecdsa',
});

export function letsEncryptPayload(v: LetsEncryptFormOutput): LetsEncryptInput {
  const dns = v.challenge === 'dns';
  return {
    domain_names: v.domains,
    dns_challenge: dns,
    key_type: v.key_type,
    ...(dns && {
      dns_provider: v.dns_provider,
      dns_provider_credentials: v.dns_provider_credentials,
      ...(v.propagation_seconds !== '' && { propagation_seconds: Number(v.propagation_seconds) }),
    }),
  };
}

export const certTitle = (c: CertificateDetail) => c.nice_name || c.domain_names[0] || `#${c.id}`;
export const providerLabel = (c: { provider: string }) =>
  c.provider === 'letsencrypt' ? "Let's Encrypt" : 'Custom';

export const certificateAccessors: FilterAccessors<CertificateDetail> = {
  searchText: (c) => `${c.nice_name} ${c.domain_names.join(' ')} ${providerLabel(c)}`,
  // Soonest expiry first: the ones that need attention on top.
  sortKey: (c) => c.expires_on ?? '9999',
};

export function daysLeft(c: { expires_on?: string | null }): number | null {
  const ms = parseNpmDate(c.expires_on);
  return ms === null ? null : daysUntil(ms);
}
