import { z } from 'zod';

import type { HostType } from './hosts';
import type { NpmSession } from './session';

/** What to read: NPM's own log, certbot's log, or one host's nginx access / error log. */
export type LogSource =
  | { type: 'system' }
  | { type: 'letsencrypt' }
  | { type: 'host'; hostType: HostType; hostId: number; channel: 'access' | 'error' };

export const LOG_LEVELS = [
  'INFO',
  'WARN',
  'ERROR',
  'DEBUG',
  'SUCCESS',
  'FATAL',
  'COMPLETE',
] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export const logTailSchema = z.object({
  lines: z.array(z.string()),
  /** Size of the whole file on the server, in bytes. */
  size: z.number(),
  /** NPM scans at most 5 MB back, so very long lines can mean fewer lines than asked for. */
  truncated: z.boolean(),
  /** False until the host has served (or failed) anything. */
  exists: z.boolean(),
});
export type LogTail = z.infer<typeof logTailSchema>;

export const MAX_LOG_LINES = 1000;
export const MAX_LOG_SEARCH = 200;

export type TailLogOptions = {
  search?: string;
  level?: LogLevel;
};

/**
 * Last `lines` lines of a log, oldest first. NPM 2.16+ and admin only: older servers answer 404,
 * non-admins 403. `search` and `level` are applied by NPM (level only on the system log).
 */
export const tailLog = (
  s: NpmSession,
  source: LogSource,
  lines: number,
  opts: TailLogOptions = {},
) => {
  const search = opts.search?.trim().slice(0, MAX_LOG_SEARCH);
  return s.call({
    path: '/logs/tail',
    query: {
      type: source.type,
      lines: String(Math.min(lines, MAX_LOG_LINES)),
      ...(source.type === 'host' && {
        host_type: source.hostType,
        host_id: String(source.hostId),
        channel: source.channel,
      }),
      ...(search ? { search } : {}),
      ...(source.type === 'system' && opts.level ? { level: opts.level } : {}),
    },
    schema: logTailSchema,
  });
};
