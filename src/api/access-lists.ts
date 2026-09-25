import { z } from 'zod';

import { accessListSummarySchema } from './schemas';
import type { NpmSession } from './session';

/** Names and ids only, for the proxy host picker. Full access list CRUD arrives in Phase 4. */
export const listAccessLists = (s: NpmSession) =>
  s.call({ path: '/nginx/access-lists', schema: z.array(accessListSummarySchema) });
