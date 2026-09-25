import type { AccessList } from '@/api/schemas';
import { accessListSummary } from '@/lib/access-list-form';

import { DetailPage, Flag, Row, Value } from './detail-parts';
import { Section } from './form-controls';

export function AccessListDetail({
  list,
  onEdit,
  onDelete,
}: {
  list: AccessList;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <DetailPage
      titles={[list.name]}
      subtitle={accessListSummary(list)}
      onEdit={onEdit}
      onDelete={onDelete}
      deleteLabel="Delete access list">
      <Section
        title="Rules"
        footer={
          list.satisfy_any
            ? 'Satisfy any: a visitor gets in with a valid login OR from an allowed address.'
            : 'Satisfy all: a visitor needs a valid login AND an allowed address.'
        }>
        <Flag label="Satisfy any" on={list.satisfy_any} />
        <Flag label="Pass auth to host" on={list.pass_auth} />
      </Section>
      <Section title={`Users · ${list.items.length}`}>
        {list.items.length === 0 ? (
          <Row label="No users">
            <Value>{''}</Value>
          </Row>
        ) : (
          list.items.map((i) => (
            <Row key={i.username} label={i.username}>
              <Value>{i.hint ?? '••••'}</Value>
            </Row>
          ))
        )}
      </Section>
      <Section title={`Access · ${list.clients.length}`}>
        {list.clients.length === 0 ? (
          <Row label="No address rules">
            <Value>{''}</Value>
          </Row>
        ) : (
          list.clients.map((c, i) => (
            <Row key={`${c.address}-${i}`} label={c.address}>
              <Value>{c.directive === 'allow' ? 'Allow' : 'Deny'}</Value>
            </Row>
          ))
        )}
      </Section>
    </DetailPage>
  );
}
