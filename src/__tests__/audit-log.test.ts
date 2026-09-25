import type { AuditLogEntry } from '@/api/schemas';
import { describeEntry, entryDetails, objectName, searchEntries } from '@/lib/audit-log';

const entry = (over: Partial<AuditLogEntry>): AuditLogEntry => ({
  id: 1,
  created_on: '2026-09-25 07:34:02',
  user_id: 1,
  object_type: 'proxy-host',
  object_id: 7,
  action: 'created',
  meta: {},
  user: { name: 'Test Admin', email: 'admin@npm-test.local' },
  ...over,
});

describe('audit log helpers', () => {
  it('names objects from meta', () => {
    expect(objectName(entry({ meta: { domain_names: ['a.com', 'b.com'] } }))).toBe('a.com +1');
    expect(objectName(entry({ object_type: 'certificate', meta: { nice_name: 'Wildcard' } }))).toBe(
      'Wildcard',
    );
    expect(objectName(entry({ object_type: 'stream', meta: { incoming_port: 9000 } }))).toBe(
      'port 9000',
    );
    expect(objectName(entry({ meta: {} }))).toBe('#7');
  });

  it('describes entries', () => {
    expect(
      describeEntry(entry({ action: 'disabled', meta: { domain_names: ['app.example.com'] } })),
    ).toBe('Disabled proxy host app.example.com');
    expect(
      describeEntry(entry({ object_type: 'dead-host', meta: { domain_names: ['x.com'] } })),
    ).toBe('Created 404 host x.com');
  });

  it('searches description and user', () => {
    const list = [
      entry({ id: 1, meta: { domain_names: ['grafana.lan'] } }),
      entry({ id: 2, action: 'deleted', object_type: 'stream', meta: { incoming_port: 22 } }),
    ];
    expect(searchEntries(list, 'GRAFANA').map((e) => e.id)).toEqual([1]);
    expect(searchEntries(list, 'deleted stream').map((e) => e.id)).toEqual([2]);
    expect(searchEntries(list, 'test admin')).toHaveLength(2);
  });

  it('masks secrets in details', () => {
    const text = entryDetails(
      entry({
        meta: {
          name: 'x',
          items: [{ username: 'u', password: 'hunter2' }],
          dns_provider_credentials: 'k=v',
        },
      }),
    );
    expect(text).not.toMatch(/hunter2|k=v/);
    expect(text).toMatch(/"username": "u"/);
  });
});
