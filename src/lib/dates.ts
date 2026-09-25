/**
 * NPM stores timestamps as SQLite `YYYY-MM-DD HH:mm:ss` in UTC; some fields are ISO strings.
 * Returns epoch ms or null.
 */
export function parseNpmDate(value: string | null | undefined): number | null {
  if (!value) return null;
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
    ? `${value.replace(' ', 'T')}Z`
    : value;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days until `ms` (negative when in the past). */
export function daysUntil(ms: number, now = Date.now()): number {
  return Math.floor((ms - now) / DAY_MS);
}

/** Local date for an NPM timestamp, e.g. "15 Oct 2026". */
export function formatNpmDate(value: string | null | undefined): string {
  const ms = parseNpmDate(value);
  if (ms === null) return '—';
  return new Date(ms).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Local date and time, e.g. "25 Sept 2026, 13:34". */
export function formatNpmDateTime(value: string | null | undefined): string {
  const ms = parseNpmDate(value);
  if (ms === null) return '—';
  return new Date(ms).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
