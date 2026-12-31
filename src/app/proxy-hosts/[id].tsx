import { router, Stack, useLocalSearchParams } from 'expo-router';
import { goBackOr } from '@/lib/navigation';
import { ActivityIndicator, Pressable, Text } from 'react-native';

import { ErrorView, StaleNotice } from '@/components/error-view';
import { NoServer } from '@/components/no-server';
import { ProxyHostDetail } from '@/components/proxy-host-detail';
import { hostTitle } from '@/lib/proxy-host-form';
import {
  confirmDeleteHost,
  useDeleteProxyHost,
  useProxyHost,
  useToggleProxyHost,
} from '@/hooks/use-proxy-hosts';
import { useLeaveOnServerSwitch } from '@/hooks/use-bound-server';
import { useActiveSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import type { Server } from '@/store/servers';
import type { NpmSession } from '@/api/session';
import { hostLogsHref } from '@/lib/sections';

export default function ProxyHostScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return <Detail server={active.server} session={active.session} />;
}

function Detail({ server, session }: { server: Server; session: NpmSession }) {
  const theme = useTheme();
  useLeaveOnServerSwitch('/proxy-hosts');
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { host, data, isLoading, error, refetch } = useProxyHost(server.id, session, id);
  const toggle = useToggleProxyHost(server.id, session);
  const remove = useDeleteProxyHost(server.id, session);

  if (isLoading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (error && !data)
    return (
      <ErrorView error={error} actions={[{ label: 'Retry', onPress: () => void refetch() }]} />
    );
  if (!host)
    return <Text style={{ color: theme.textSecondary, padding: 16 }}>Proxy host not found.</Text>;

  const edit = () => router.push({ pathname: '/proxy-hosts/edit/[id]', params: { id: host.id } });

  return (
    <>
      <Stack.Screen
        options={{
          title: hostTitle(host),
          headerRight: () => (
            <Pressable onPress={edit} accessibilityRole="button" hitSlop={10}>
              <Text style={{ color: theme.tint, fontSize: 17 }}>Edit</Text>
            </Pressable>
          ),
        }}
      />
      <ProxyHostDetail
        host={host}
        onToggle={(enabled) => toggle.mutate({ id: host.id, enabled })}
        onEdit={edit}
        onDelete={() =>
          confirmDeleteHost(host, () =>
            remove.mutate(host.id, { onSuccess: () => goBackOr('/proxy-hosts') }),
          )
        }
        onLogs={() => router.push(hostLogsHref('proxy', host.id, hostTitle(host)))}
      />
      <StaleNotice error={error} onRetry={() => void refetch()} />
    </>
  );
}
