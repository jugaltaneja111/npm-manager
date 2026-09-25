import { z } from 'zod';

import type { AccessList, AccessListInput } from '@/api/schemas';

import type { FilterAccessors } from './resource-filter';

// NPM accepts an IPv4/IPv6 address or CIDR, or the keyword "all".
const IPV4 = /^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/;
const IPV6 = /^[0-9a-f:]+(\/\d{1,3})?$/i;

export const accessListFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Give the access list a name'),
    satisfy_any: z.boolean(),
    pass_auth: z.boolean(),
    items: z.array(
      z.object({
        username: z.string().trim().min(1, 'Enter a username'),
        password: z.string(),
        /** Existing users may leave the password empty to keep it. */
        existing: z.boolean(),
      }),
    ),
    clients: z.array(
      z.object({
        directive: z.enum(['allow', 'deny']),
        address: z
          .string()
          .trim()
          .refine(
            (a) => a === 'all' || IPV4.test(a) || (a.includes(':') && IPV6.test(a)),
            'Use an IP, a CIDR range like 192.168.0.0/24, or "all"',
          ),
      }),
    ),
  })
  .superRefine((v, ctx) => {
    v.items.forEach((item, i) => {
      if (!item.existing && item.password === '') {
        ctx.addIssue({
          code: 'custom',
          message: 'New users need a password',
          path: ['items', i, 'password'],
        });
      }
    });
    const names = v.items.map((i) => i.username.trim());
    names.forEach((n, i) => {
      if (n && names.indexOf(n) !== i) {
        ctx.addIssue({
          code: 'custom',
          message: 'Usernames must be unique',
          path: ['items', i, 'username'],
        });
      }
    });
  });
export type AccessListFormInput = z.input<typeof accessListFormSchema>;
export type AccessListFormOutput = z.output<typeof accessListFormSchema>;

export const accessListDefaults = (a?: AccessList): AccessListFormInput => ({
  name: a?.name ?? '',
  satisfy_any: a?.satisfy_any ?? false,
  pass_auth: a?.pass_auth ?? false,
  items: (a?.items ?? []).map((i) => ({ username: i.username, password: '', existing: true })),
  clients: (a?.clients ?? []).map((c) => ({ directive: c.directive, address: c.address })),
});

export const accessListPayload = (v: AccessListFormOutput): AccessListInput => ({
  name: v.name,
  satisfy_any: v.satisfy_any,
  pass_auth: v.pass_auth,
  // Empty password on an existing user = keep the current one (NPM behaviour).
  items: v.items.map((i) => ({ username: i.username, password: i.password })),
  clients: v.clients.map((c) => ({ directive: c.directive, address: c.address })),
});

export function accessListSummary(a: AccessList): string {
  const users = `${a.items.length} user${a.items.length === 1 ? '' : 's'}`;
  const rules = `${a.clients.length} rule${a.clients.length === 1 ? '' : 's'}`;
  return `${users} · ${rules} · used by ${a.proxy_host_count} host${a.proxy_host_count === 1 ? '' : 's'}`;
}

export const accessListAccessors: FilterAccessors<AccessList> = {
  searchText: (a) =>
    `${a.name} ${a.items.map((i) => i.username).join(' ')} ${a.clients.map((c) => c.address).join(' ')}`,
  sortKey: (a) => a.name.toLowerCase(),
};
