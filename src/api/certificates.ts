import { z } from 'zod';

import {
  certificateDetailSchema,
  certificateSchema,
  dnsProviderSchema,
  type LetsEncryptInput,
} from './schemas';
import type { NpmSession } from './session';

const BASE = '/nginx/certificates';
/** certbot runs inside the request; a DNS challenge waits for propagation (default 120s + retries). */
const CERTBOT_TIMEOUT_MS = 5 * 60_000;

/** Summary list (dashboard, pickers). `meta` (which holds private keys) is stripped by the schema. */
export function listCertificates(session: NpmSession) {
  return session.call({ path: BASE, schema: z.array(certificateSchema) });
}

export function listCertificateDetails(session: NpmSession) {
  return session.call({ path: BASE, schema: z.array(certificateDetailSchema) });
}

export function listDnsProviders(session: NpmSession) {
  return session.call({ path: `${BASE}/dns-providers`, schema: z.array(dnsProviderSchema) });
}

export function createLetsEncryptCertificate(session: NpmSession, input: LetsEncryptInput) {
  const meta: Record<string, unknown> = {
    dns_challenge: input.dns_challenge,
    key_type: input.key_type,
  };
  if (input.dns_challenge) {
    meta.dns_provider = input.dns_provider;
    meta.dns_provider_credentials = input.dns_provider_credentials;
    if (input.propagation_seconds !== undefined)
      meta.propagation_seconds = input.propagation_seconds;
  }
  return session.call({
    path: BASE,
    method: 'POST',
    body: { provider: 'letsencrypt', domain_names: input.domain_names, meta },
    schema: certificateDetailSchema,
    timeoutMs: CERTBOT_TIMEOUT_MS,
  });
}

export function renewCertificate(session: NpmSession, id: number) {
  return session.call({
    path: `${BASE}/${id}/renew`,
    method: 'POST',
    schema: certificateDetailSchema,
    timeoutMs: CERTBOT_TIMEOUT_MS,
  });
}

export function deleteCertificate(session: NpmSession, id: number) {
  return session.call({ path: `${BASE}/${id}`, method: 'DELETE', schema: z.boolean() });
}
