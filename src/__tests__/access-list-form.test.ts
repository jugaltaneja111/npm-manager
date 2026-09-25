import type { AccessList } from '@/api/schemas';
import {
  accessListDefaults,
  accessListFormSchema,
  accessListPayload,
  accessListSummary,
} from '@/lib/access-list-form';

const list: AccessList = {
  id: 1,
  created_on: '',
  name: 'Home LAN',
  satisfy_any: true,
  pass_auth: false,
  proxy_host_count: 2,
  items: [{ username: 'demo', hint: 'd****' }],
  clients: [{ address: '192.168.0.0/24', directive: 'allow' }],
};
const messages = (v: object) =>
  accessListFormSchema.safeParse(v).error?.issues.map((i) => i.message) ?? [];

describe('access list form', () => {
  it('keeps existing passwords by sending them empty', () => {
    const form = accessListDefaults(list);
    form.items.push({ username: 'bob', password: 'secret', existing: false });
    expect(accessListPayload(accessListFormSchema.parse(form))).toEqual({
      name: 'Home LAN',
      satisfy_any: true,
      pass_auth: false,
      items: [
        { username: 'demo', password: '' },
        { username: 'bob', password: 'secret' },
      ],
      clients: [{ directive: 'allow', address: '192.168.0.0/24' }],
    });
  });

  it('requires passwords for new users, unique usernames and valid addresses', () => {
    const base = accessListDefaults(list);
    expect(
      messages({
        ...base,
        items: [...base.items, { username: 'new', password: '', existing: false }],
      }),
    ).toContain('New users need a password');
    expect(
      messages({
        ...base,
        items: [...base.items, { username: 'demo', password: 'x', existing: false }],
      }),
    ).toContain('Usernames must be unique');
    expect(messages({ ...base, clients: [{ directive: 'deny', address: 'my-laptop' }] })).toContain(
      'Use an IP, a CIDR range like 192.168.0.0/24, or "all"',
    );
    for (const address of ['all', '10.0.0.1', '10.0.0.0/8', 'fd00::/8']) {
      expect(messages({ ...base, clients: [{ directive: 'allow', address }] })).toEqual([]);
    }
  });

  it('summarises users, rules and usage', () => {
    expect(accessListSummary(list)).toBe('1 user · 1 rule · used by 2 hosts');
  });
});
