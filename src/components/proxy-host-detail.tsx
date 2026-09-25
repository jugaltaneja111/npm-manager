import type { ProxyHost } from '@/api/schemas';
import type { NpmSession } from '@/api/session';
import { useAccessListOptions } from '@/hooks/use-proxy-hosts';
import { useActiveSession } from '@/hooks/use-session';
import { hostTarget } from '@/lib/proxy-host-form';

import {
  CodeSection,
  DetailPage,
  Flag,
  Row,
  SslSection,
  StatusSection,
  Value,
} from './detail-parts';
import { Section } from './form-controls';

export function ProxyHostDetail({
  host,
  onToggle,
  onEdit,
  onDelete,
  onLogs,
}: {
  host: ProxyHost;
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
  onLogs?: () => void;
}) {
  return (
    <DetailPage
      titles={host.domain_names}
      subtitle={`→ ${hostTarget(host)}`}
      onEdit={onEdit}
      onDelete={onDelete}
      onLogs={onLogs}
      deleteLabel="Delete proxy host">
      <StatusSection item={host} onToggle={onToggle} />
      <Section title="Options">
        <Flag label="Cache assets" on={host.caching_enabled} />
        <Flag label="Block common exploits" on={host.block_exploits} />
        <Flag label="Websockets support" on={host.allow_websocket_upgrade} />
        <Row label="Access list">
          <Value>{host.access_list?.name ?? 'Publicly accessible'}</Value>
        </Row>
      </Section>
      <SslSection item={host} />
      <Section>
        <Flag label="Trust upstream forwarded proto" on={host.trust_forwarded_proto ?? false} />
      </Section>
      {host.locations.length > 0 && (
        <Section title={`Custom locations · ${host.locations.length}`}>
          {host.locations.map((l, i) => (
            <Row key={`${l.path}-${i}`} label={l.path}>
              <Value>
                {l.forward_scheme}://{l.forward_host}:{l.forward_port}
                {l.forward_path ?? ''}
                {l.access_list_id ? <LocationAccessList id={l.access_list_id} /> : null}
              </Value>
            </Row>
          ))}
        </Section>
      )}
      <CodeSection title="Advanced config" code={host.advanced_config} />
    </DetailPage>
  );
}

/** " · 🔒 <name>" for a location's access list (NPM 2.16+ per-path lists). */
function LocationAccessList({ id }: { id: number }) {
  const active = useActiveSession();
  return active ? (
    <AccessListName id={id} serverId={active.server.id} session={active.session} />
  ) : (
    ` · access list #${id}`
  );
}

function AccessListName({
  id,
  serverId,
  session,
}: {
  id: number;
  serverId: string;
  session: NpmSession;
}) {
  const lists = useAccessListOptions(serverId, session);
  return ` · 🔒 ${lists.data?.find((a) => a.id === id)?.name ?? `access list #${id}`}`;
}
