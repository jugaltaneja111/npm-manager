import { router } from 'expo-router';

import type { ProxyHost } from '@/api/schemas';
import type { NpmSession } from '@/api/session';
import { NoServer } from '@/components/no-server';
import { ProxyHostDetail } from '@/components/proxy-host-detail';
import { ResourceList } from '@/components/resource-list';
import type { RowDescription } from '@/components/resource-row';
import { OfflineBadge, SslBadge, TextBadge } from '@/components/row-badges';
import {
  confirmDeleteHost,
  useDeleteProxyHost,
  useProxyHosts,
  useToggleProxyHost,
} from '@/hooks/use-proxy-hosts';
import { useActiveSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { hostStatus, isOffline } from '@/lib/host-status';
import { hostA11ySummary } from '@/lib/host-summary';
import { hostTarget, hostTitle, proxyHostAccessors } from '@/lib/proxy-host-form';
import { hostLogsHref } from '@/lib/sections';

export default function ProxyHostsScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return <ProxyHosts key={active.server.id} serverId={active.server.id} session={active.session} />;
}

export function describeProxyHost(h: ProxyHost): RowDescription {
  const status = hostStatus(h);
  const extra = h.domain_names.length - 1;
  return {
    title: hostTitle(h),
    extra,
    subtitle: `→ ${hostTarget(h)}`,
    status,
    enabled: h.enabled,
    a11ySummary: hostA11ySummary({
      title: hostTitle(h),
      extra,
      detail: `forwards to ${hostTarget(h)}`,
      status,
      ssl: h.certificate_id > 0,
    }),
    badges:
      h.certificate_id > 0 || h.access_list || isOffline(h) ? (
        <>
          {h.certificate_id > 0 && <SslBadge />}
          {h.access_list && <TextBadge text={`🔒 ${h.access_list.name}`} />}
          {isOffline(h) && <OfflineBadge />}
        </>
      ) : undefined,
  };
}

function ProxyHosts({ serverId, session }: { serverId: string; session: NpmSession }) {
  const theme = useTheme();
  const query = useProxyHosts(serverId, session);
  const toggle = useToggleProxyHost(serverId, session);
  const remove = useDeleteProxyHost(serverId, session);

  const del = (h: ProxyHost, clear: () => void) =>
    confirmDeleteHost(h, () => {
      clear();
      remove.mutate(h.id);
    });
  const edit = (id: number) => router.push({ pathname: '/proxy-hosts/edit/[id]', params: { id } });

  return (
    <ResourceList
      query={query}
      accessors={proxyHostAccessors}
      describe={describeProxyHost}
      onToggle={(h, enabled) => toggle.mutate({ id: h.id, enabled })}
      actionsFor={(h, clear) => [
        {
          label: h.enabled ? 'Disable' : 'Enable',
          color: h.enabled ? theme.warning : theme.success,
          onPress: () => toggle.mutate({ id: h.id, enabled: !h.enabled }),
        },
        { label: 'Delete', color: theme.danger, onPress: () => del(h, clear) },
      ]}
      renderDetail={(h, clear) => (
        <ProxyHostDetail
          host={h}
          onToggle={(enabled) => toggle.mutate({ id: h.id, enabled })}
          onEdit={() => edit(h.id)}
          onDelete={() => del(h, clear)}
          onLogs={() => router.push(hostLogsHref('proxy', h.id, hostTitle(h)))}
        />
      )}
      detailHref={(id) => ({ pathname: '/proxy-hosts/[id]', params: { id } })}
      newHref="/proxy-hosts/new"
      newLabel="Add proxy host"
      noun="proxy hosts"
      searchPlaceholder="Search domains or targets"
    />
  );
}
