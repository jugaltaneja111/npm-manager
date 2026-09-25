import type { ProxyHost } from '@/api/schemas';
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
}: {
  host: ProxyHost;
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <DetailPage
      titles={host.domain_names}
      subtitle={`→ ${hostTarget(host)}`}
      onEdit={onEdit}
      onDelete={onDelete}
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
              </Value>
            </Row>
          ))}
        </Section>
      )}
      <CodeSection title="Advanced config" code={host.advanced_config} />
    </DetailPage>
  );
}
