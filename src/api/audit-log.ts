import { z } from 'zod';

import { auditLogEntrySchema } from './schemas';
import type { NpmSession } from './session';

/** NPM returns the latest 100 entries, newest first, with no paging parameters. */
export const listAuditLog = (s: NpmSession, search?: string) =>
  s.call({
    path: '/audit-log',
    query: { expand: 'user', query: search?.trim() || undefined },
    schema: z.array(auditLogEntrySchema),
  });
