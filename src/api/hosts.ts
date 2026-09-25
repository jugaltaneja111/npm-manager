import { z } from 'zod';

import { hostSummarySchema } from './schemas';
import type { NpmSession } from './session';

export const HOST_TYPES = {
  proxy: { path: '/nginx/proxy-hosts', label: 'Proxy hosts' },
  redirection: { path: '/nginx/redirection-hosts', label: 'Redirection hosts' },
  stream: { path: '/nginx/streams', label: 'Streams' },
  dead: { path: '/nginx/dead-hosts', label: '404 hosts' },
} as const;
export type HostType = keyof typeof HOST_TYPES;

/** Lightweight list used by the dashboard. Full typed CRUD per resource arrives in Phase 3/4. */
export function listHostSummaries(session: NpmSession, type: HostType) {
  return session.call({ path: HOST_TYPES[type].path, schema: z.array(hostSummarySchema) });
}
