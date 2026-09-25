import { router } from 'expo-router';

import type { NpmSession } from '@/api/session';
import { AccessListDetail } from '@/components/access-list-detail';
import { Badge } from '@/components/badge';
import { NoServer } from '@/components/no-server';
import { ResourceList } from '@/components/resource-list';
import {
  confirmDeleteAccessList,
  useAccessLists,
  useDeleteAccessList,
} from '@/hooks/use-access-lists';
import { useActiveSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { accessListAccessors, accessListSummary } from '@/lib/access-list-form';

export default function AccessListsScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return (
    <AccessLists key={active.server.id} serverId={active.server.id} session={active.session} />
  );
}

function AccessLists({ serverId, session }: { serverId: string; session: NpmSession }) {
  const theme = useTheme();
  const query = useAccessLists(serverId, session);
  const remove = useDeleteAccessList(serverId, session);
  const edit = (id: number) => router.push({ pathname: '/access-lists/edit/[id]', params: { id } });

  return (
    <ResourceList
      query={query}
      accessors={accessListAccessors}
      describe={(a) => ({
        title: a.name,
        subtitle: accessListSummary(a),
        status: 'none',
        badges: a.satisfy_any ? <Badge label="Satisfy any" /> : <Badge label="Satisfy all" />,
      })}
      actionsFor={(a, clear) => [
        { label: 'Edit', color: theme.tint, onPress: () => edit(a.id) },
        {
          label: 'Delete',
          color: theme.danger,
          onPress: () =>
            confirmDeleteAccessList(a, () => {
              clear();
              remove.mutate(a.id);
            }),
        },
      ]}
      renderDetail={(a, clear) => (
        <AccessListDetail
          list={a}
          onEdit={() => edit(a.id)}
          onDelete={() =>
            confirmDeleteAccessList(a, () => {
              clear();
              remove.mutate(a.id);
            })
          }
        />
      )}
      detailHref={(id) => ({ pathname: '/access-lists/[id]', params: { id } })}
      newHref="/access-lists/new"
      newLabel="Add access list"
      noun="access lists"
      searchPlaceholder="Search names, users or addresses"
    />
  );
}
