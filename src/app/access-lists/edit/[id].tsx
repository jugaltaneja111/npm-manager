import { useLocalSearchParams } from 'expo-router';
import { goBackOr } from '@/lib/navigation';
import { ActivityIndicator, Text } from 'react-native';

import type { NpmSession } from '@/api/session';
import { AccessListForm } from '@/components/access-list-form';
import { ErrorView } from '@/components/error-view';
import { NoServer } from '@/components/no-server';
import { useAccessLists } from '@/hooks/use-access-lists';
import { useLeaveOnServerSwitch } from '@/hooks/use-bound-server';
import { useActiveSession } from '@/hooks/use-session';

export default function EditAccessListScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return <Edit serverId={active.server.id} session={active.session} />;
}

function Edit({ serverId, session }: { serverId: string; session: NpmSession }) {
  useLeaveOnServerSwitch('/access-lists');
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const query = useAccessLists(serverId, session);
  const list = query.data?.find((a) => a.id === id);
  if (query.isLoading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  // Only when there's nothing to edit: a failed background refresh must not discard typed input.
  if (query.error && !query.data)
    return (
      <ErrorView
        error={query.error}
        actions={[{ label: 'Retry', onPress: () => void query.refetch() }]}
      />
    );
  if (!list) return <Text style={{ padding: 16 }}>This access list no longer exists.</Text>;
  return (
    <AccessListForm
      key={list.id}
      serverId={serverId}
      session={session}
      list={list}
      onDone={() => goBackOr('/access-lists')}
    />
  );
}
