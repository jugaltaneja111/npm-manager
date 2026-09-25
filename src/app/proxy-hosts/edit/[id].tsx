import { useLocalSearchParams } from 'expo-router';
import { goBackOr } from '@/lib/navigation';
import { ActivityIndicator, Text } from 'react-native';

import type { NpmSession } from '@/api/session';
import { ErrorView } from '@/components/error-view';
import { NoServer } from '@/components/no-server';
import { ProxyHostForm } from '@/components/proxy-host-form';
import { useProxyHost } from '@/hooks/use-proxy-hosts';
import { useActiveSession } from '@/hooks/use-session';

export default function EditProxyHostScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return <Edit serverId={active.server.id} session={active.session} />;
}

function Edit({ serverId, session }: { serverId: string; session: NpmSession }) {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { host, isLoading, error } = useProxyHost(serverId, session, id);
  if (isLoading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (error) return <ErrorView error={error} />;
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
