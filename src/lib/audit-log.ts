import type { AuditLogEntry } from '@/api/schemas';

const OBJECT_LABELS: Record<string, string> = {
  'proxy-host': 'Proxy host',
  'redirection-host': 'Redirection host',
  'dead-host': '404 host',
  stream: 'Stream',
  certificate: 'Certificate',
  'access-list': 'Access list',
  user: 'User',
};

export const objectLabel = (type: string) => OBJECT_LABELS[type] ?? type;

/** Best human name for the object an entry is about, from what NPM stored in `meta`. */
export function objectName(e: AuditLogEntry): string {
  const m = e.meta as Record<string, unknown>;
  const domains = Array.isArray(m.domain_names) ? (m.domain_names as unknown[]) : [];
  if (typeof domains[0] === 'string')
    return domains.length > 1 ? `${domains[0]} +${domains.length - 1}` : domains[0];
  for (const key of ['nice_name', 'name', 'email'] as const) {
    if (typeof m[key] === 'string' && m[key]) return m[key] as string;
  }
  if (typeof m.incoming_port === 'number') return `port ${m.incoming_port}`;
  return `#${e.object_id}`;
}

/** "Created proxy host app.example.com" */
export function describeEntry(e: AuditLogEntry): string {
  const verb = e.action.charAt(0).toUpperCase() + e.action.slice(1);
  return `${verb} ${objectLabel(e.object_type).toLowerCase()} ${objectName(e)}`;
}

export const actorName = (e: AuditLogEntry) =>
  e.user?.name || e.user?.email || `user #${e.user_id}`;

/**
 * Client-side search over the 100 entries NPM returns. (NPM's own `query` param matches
 * `meta LIKE '%text'` without a trailing wildcard, so it only finds meta that *ends* with the text.)
 */
export function searchEntries(entries: AuditLogEntry[], search: string): AuditLogEntry[] {
  const q = search.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter((e) =>
    `${describeEntry(e)} ${actorName(e)} ${e.user?.email ?? ''}`.toLowerCase().includes(q),
  );
}

/** Metadata shown when an entry is expanded; secrets NPM might store are masked. */
export function entryDetails(e: AuditLogEntry): string {
  return JSON.stringify(
    e.meta,
    (key, value) =>
      /password|secret|credentials|certificate_key|token/i.test(key) && value ? '••••' : value,
    2,
  );
}

export const PAGE_SIZE = 25;
