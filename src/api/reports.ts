import { hostReportSchema } from './schemas';
import type { NpmSession } from './session';

export function getHostReport(session: NpmSession) {
  return session.call({ path: '/reports/hosts', schema: hostReportSchema });
}
