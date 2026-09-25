import type { Href } from 'expo-router';

import type { HostType } from '@/api/hosts';
import type { IconName } from '@/components/icon';

export type Section = { href: Href; match: string; label: string; icon: IconName };

/** App sections in sidebar order (iPad) — the dashboard links to the same places on iPhone. */
export const SECTIONS: Section[] = [
  { href: '/', match: '/', label: 'Dashboard', icon: 'dashboard' },
  { href: '/proxy-hosts', match: '/proxy-hosts', label: 'Proxy Hosts', icon: 'proxy' },
  {
    href: '/redirection-hosts',
    match: '/redirection-hosts',
    label: 'Redirection Hosts',
    icon: 'redirect',
  },
  { href: '/streams', match: '/streams', label: 'Streams', icon: 'stream' },
  { href: '/dead-hosts', match: '/dead-hosts', label: '404 Hosts', icon: 'notFound' },
  { href: '/certificates', match: '/certificates', label: 'Certificates', icon: 'certificate' },
  { href: '/access-lists', match: '/access-lists', label: 'Access Lists', icon: 'accessList' },
  { href: '/audit-log', match: '/audit-log', label: 'Audit Log', icon: 'auditLog' },
  { href: '/logs', match: '/logs', label: 'Logs', icon: 'logs' },
  { href: '/settings', match: '/settings', label: 'Settings', icon: 'settings' },
];

/** Dashboard card → list screen. */
export const HOST_TYPE_ROUTES: Record<HostType, Href> = {
  proxy: '/proxy-hosts',
  redirection: '/redirection-hosts',
  stream: '/streams',
  dead: '/dead-hosts',
};

/** Host log route for a host type and id (NPM 2.16+ log viewer). */
export const hostLogsHref = (hostType: HostType, hostId: number, title: string): Href => ({
  pathname: '/logs/[hostType]/[hostId]',
  params: { hostType, hostId: String(hostId), title },
});
