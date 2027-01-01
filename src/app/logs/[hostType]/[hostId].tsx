import { useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';

import { HOST_TYPES, type HostType } from '@/api/hosts';
import { LogViewer } from '@/components/log-viewer';
import { NoServer } from '@/components/no-server';
import { useLeaveOnServerSwitch } from '@/hooks/use-bound-server';
import { useActiveSession } from '@/hooks/use-session';

/** One host's nginx access / error log, opened from the host's detail screen. */
export default function HostLogsScreen() {
  const active = useActiveSession();
  useLeaveOnServerSwitch('/');
  const { hostType, hostId, title } = useLocalSearchParams<{
    hostType: string;
    hostId: string;
    title?: string;
  }>();
  if (!active) return <NoServer />;
  const id = Number(hostId);
  if (!(hostType in HOST_TYPES) || !Number.isInteger(id) || id < 1) {
    return <Text style={{ padding: 16 }}>Unknown host.</Text>;
  }
  return (
    <LogViewer
      key={`${active.server.id}-${hostType}-${id}`}
      serverId={active.server.id}
      session={active.session}
      initialSource={{
        type: 'host',
        hostType: hostType as HostType,
        hostId: id,
        channel: 'access',
      }}
      title={title || 'Host logs'}
    />
  );
}
