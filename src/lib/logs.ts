import { ApiError } from '@/api/errors';
import type { LogSource } from '@/api/logs';

export type LineTone = 'danger' | 'warning' | 'success';

/** NPM's proxy access log starts `[time] cache upstream_status status - METHOD …`. */
const ACCESS_STATUS = /^\[[^\]]+\]\s+\S+\s+\S+\s+(\d{3})\s/;
/** nginx error log: `2026/09/25 10:00:00 [error] …`. */
const NGINX_LEVEL = /^\d{4}\/\d{2}\/\d{2} [\d:]+ \[(\w+)\]/;
/** NPM's own backend log: `… ERROR   [scope] …`. */
const NPM_LEVEL = /\s(ERROR|FATAL|WARN|SUCCESS|COMPLETE)\s+\[/;

/** Colour hint for a log line: HTTP 5xx / errors red, 4xx / warnings orange. */
export function lineTone(line: string): LineTone | undefined {
  const status = ACCESS_STATUS.exec(line)?.[1];
  if (status) return status >= '500' ? 'danger' : status >= '400' ? 'warning' : undefined;
  const nginx = NGINX_LEVEL.exec(line)?.[1];
  if (nginx) {
    if (['error', 'crit', 'alert', 'emerg'].includes(nginx)) return 'danger';
    return nginx === 'warn' ? 'warning' : undefined;
  }
  const npm = NPM_LEVEL.exec(line)?.[1];
  if (npm === 'ERROR' || npm === 'FATAL') return 'danger';
  if (npm === 'WARN') return 'warning';
  if (npm === 'SUCCESS' || npm === 'COMPLETE') return 'success';
  // certbot writes free text; its failures are worth spotting.
  if (/\b(error|failed|traceback)\b/i.test(line)) return 'danger';
  return undefined;
}

export function filterLines(lines: string[], search: string): string[] {
  const needle = search.trim().toLowerCase();
  return needle ? lines.filter((l) => l.toLowerCase().includes(needle)) : lines;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** A plain explanation for the two expected refusals, or null to show the error as is. */
export function logsUnavailableReason(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 404) {
    return 'Logs need Nginx Proxy Manager 2.16 or later. This server runs an older version.';
  }
  if (error.status === 403) return 'Only NPM administrators can view logs.';
  return null;
}

export const logQueryKey = (
  serverId: string,
  source: LogSource,
  lines: number,
  search = '',
  level = '',
) => [
  'server',
  serverId,
  'logs',
  source.type === 'host' ? `${source.hostType}-${source.hostId}-${source.channel}` : source.type,
  lines,
  search,
  level,
];
