import { LogViewer } from '@/components/log-viewer';
import { NoServer } from '@/components/no-server';
import { useLeaveOnServerSwitch } from '@/hooks/use-bound-server';
import { useActiveSession } from '@/hooks/use-session';

/** NPM's own logs (system, Let's Encrypt). Host logs open from each host's detail screen. */
export default function LogsScreen() {
  const active = useActiveSession();
  useLeaveOnServerSwitch('/');
  if (!active) return <NoServer />;
  return (
    <LogViewer
      key={active.server.id}
      serverId={active.server.id}
      session={active.session}
      initialSource={{ type: 'system' }}
      title="Logs"
    />
  );
}
