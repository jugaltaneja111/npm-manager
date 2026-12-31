import { router, Stack, useLocalSearchParams } from 'expo-router';
import { goBackOr } from '@/lib/navigation';
import { ActivityIndicator, Pressable, Text } from 'react-native';

import type { NpmSession } from '@/api/session';
import { AccessListDetail } from '@/components/access-list-detail';
import { ErrorView, StaleNotice } from '@/components/error-view';
import { NoServer } from '@/components/no-server';
import {
  confirmDeleteAccessList,
  useAccessLists,
  useDeleteAccessList,
} from '@/hooks/use-access-lists';
import { useLeaveOnServerSwitch } from '@/hooks/use-bound-server';
import { useActiveSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';

export default function AccessListScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return <Detail serverId={active.server.id} session={active.session} />;
}

function Detail({ serverId, session }: { serverId: string; session: NpmSession }) {
  const theme = useTheme();
  useLeaveOnServerSwitch('/access-lists');
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const query = useAccessLists(serverId, session);
  const remove = useDeleteAccessList(serverId, session);
  const list = query.data?.find((a) => a.id === id);

  if (query.isLoading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (query.error && !query.data)
    return (
      <ErrorView
        error={query.error}
        actions={[{ label: 'Retry', onPress: () => void query.refetch() }]}
      />
    );
  if (!list) return <Text style={{ padding: 16 }}>This access list no longer exists.</Text>;

  const edit = () => router.push({ pathname: '/access-lists/edit/[id]', params: { id: list.id } });
  return (
    <>
      <Stack.Screen
        options={{
          title: list.name,
          headerRight: () => (
            <Pressable onPress={edit} accessibilityRole="button" hitSlop={10}>
              <Text style={{ color: theme.tint, fontSize: 17 }}>Edit</Text>
            </Pressable>
          ),
        }}
      />
      <AccessListDetail
        list={list}
        onEdit={edit}
        onDelete={() =>
          confirmDeleteAccessList(list, () =>
            remove.mutate(list.id, { onSuccess: () => goBackOr('/access-lists') }),
          )
        }
      />
      <StaleNotice error={query.error} onRetry={() => void query.refetch()} />
    </>
  );
}
