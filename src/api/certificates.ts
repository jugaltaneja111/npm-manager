import { z } from 'zod';

import { certificateSchema } from './schemas';
import type { NpmSession } from './session';

export function listCertificates(session: NpmSession) {
  return session.call({ path: '/nginx/certificates', schema: z.array(certificateSchema) });
}
