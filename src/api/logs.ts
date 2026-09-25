import { z } from 'zod';

import type { HostType } from './hosts';
import type { NpmSession } from './session';

/** What to read: NPM's own log, certbot's log, or one host's nginx access / error log. */
export type LogSource =
  | { type: 'system' }
  | { type: 'letsencrypt' }
  | { type: 'host'; hostType: HostType; hostId: number; channel: 'access' | 'error' };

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

/**
 * Last `lines` lines of a log, oldest first. NPM 2.16+ and admin only: older servers answer 404,
 * non-admins 403. Search is done in the app so typing doesn't refetch.
 */
export const tailLog = (s: NpmSession, source: LogSource, lines: number) =>
  s.call({
    path: '/logs/tail',
    query: {
      type: source.type,
      lines: String(Math.min(lines, MAX_LOG_LINES)),
      ...(source.type === 'host' && {
        host_type: source.hostType,
        host_id: String(source.hostId),
        channel: source.channel,
      }),
    },
    schema: logTailSchema,
  });
