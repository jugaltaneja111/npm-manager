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
