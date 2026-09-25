import type { RowStatus } from '@/components/resource-row';

type HostLike = { enabled: boolean; meta?: { nginx_online?: boolean } };

/** Disabled beats everything; NPM sets nginx_online=false when the generated config failed. */
export function hostStatus(h: HostLike): RowStatus {
  if (!h.enabled) return 'disabled';
  return h.meta?.nginx_online === false ? 'offline' : 'online';
}

export const isOffline = (h: HostLike) => hostStatus(h) === 'offline';
