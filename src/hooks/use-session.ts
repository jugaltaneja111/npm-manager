import { useMemo } from 'react';

import { getSession, type NpmSession } from '@/api/session';
import { secureStore } from '@/storage/secrets';
import { useActiveServer, type Server } from '@/store/servers';

export function sessionFor(server: Server): NpmSession {
  return getSession(
    { id: server.id, baseUrl: server.baseUrl, identity: server.identity },
    secureStore,
  );
}

/** Session for the active server, or null when no server is configured. */
export function useActiveSession(): { server: Server; session: NpmSession } | null {
  const server = useActiveServer();
  return useMemo(() => (server ? { server, session: sessionFor(server) } : null), [server]);
}
