import type { HostType } from '@/api/hosts';
import type { Certificate, HostSummary } from '@/api/schemas';

import { daysUntil, parseNpmDate } from './dates';

export type HostCounts = { total: number; enabled: number; disabled: number; offline: number };

export function countHosts(hosts: HostSummary[]): HostCounts {
  let enabled = 0;
  let offline = 0;
  for (const h of hosts) {
    if (!h.enabled) continue;
    enabled++;
    // NPM sets nginx_online=false when the generated config failed to load.
    if (h.meta?.nginx_online === false) offline++;
  }
  return { total: hosts.length, enabled, disabled: hosts.length - enabled, offline };
}

export type ExpiringCertificate = Certificate & { daysLeft: number };

export const EXPIRY_WARNING_DAYS = 30;

/** Certificates expiring within `withinDays` (including already expired), soonest first. */
export function expiringCertificates(
  certs: Certificate[],
  withinDays = EXPIRY_WARNING_DAYS,
  now = Date.now(),
): ExpiringCertificate[] {
  return certs
    .flatMap((c) => {
      const ms = parseNpmDate(c.expires_on);
      if (ms === null) return [];
      const daysLeft = daysUntil(ms, now);
      return daysLeft <= withinDays ? [{ ...c, daysLeft }] : [];
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

export type DashboardCounts = Record<HostType, HostCounts>;
