import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useServers } from '@/store/servers';

/**
 * Detail and edit screens load by numeric id from the active server. If the user switches
 * servers while the screen is open, leave so the same id on the new server is never shown.
 */
export function useLeaveOnServerSwitch(fallback: Href) {
  const activeId = useServers((s) => s.activeId);
  const openedFor = useRef(activeId);
  useEffect(() => {
    if (openedFor.current && activeId && activeId !== openedFor.current) {
      router.replace(fallback);
    }
  }, [activeId, fallback]);
}
