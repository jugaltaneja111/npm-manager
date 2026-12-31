import { useLocalSearchParams } from 'expo-router';
import { goBackOr } from '@/lib/navigation';
import { ActivityIndicator, Text } from 'react-native';

import type { NpmSession } from '@/api/session';
import { ErrorView } from '@/components/error-view';
import { NoServer } from '@/components/no-server';
import { ProxyHostForm } from '@/components/proxy-host-form';
import { useProxyHost } from '@/hooks/use-proxy-hosts';
import { useLeaveOnServerSwitch } from '@/hooks/use-bound-server';
import { useActiveSession } from '@/hooks/use-session';

export default function EditProxyHostScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return <Edit serverId={active.server.id} session={active.session} />;
}

function Edit({ serverId, session }: { serverId: string; session: NpmSession }) {
  useLeaveOnServerSwitch('/proxy-hosts');
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { host, data, isLoading, error, refetch } = useProxyHost(serverId, session, id);
  if (isLoading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  // Only when there's nothing to edit: a failed background refresh must not discard typed input.
  if (error && !data)
    return (
      <ErrorView error={error} actions={[{ label: 'Retry', onPress: () => void refetch() }]} />
    );
  if (!host) return <Text style={{ padding: 16 }}>Proxy host not found.</Text>;
  return (
    <ProxyHostForm
      key={host.id}
      serverId={serverId}
      session={session}
      host={host}
      onDone={() => goBackOr('/proxy-hosts')}
      onCancel={() => goBackOr('/proxy-hosts')}
    />
  );
}
