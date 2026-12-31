import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, Text } from 'react-native';

import type { NpmSession } from '@/api/session';
import { useActiveSession } from '@/hooks/use-session';
import {
  confirmDelete,
  useDeleteResource,
  useResourceList,
  useSaveResource,
  useToggleResource,
} from '@/hooks/use-resource';
import { useLeaveOnServerSwitch } from '@/hooks/use-bound-server';
import { useTheme } from '@/hooks/use-theme';
import { goBackOr } from '@/lib/navigation';
import type { HostDef, HostItem } from '@/resources/types';
import { hostLogsHref } from '@/lib/sections';

import { ErrorView, StaleNotice } from './error-view';
import { NoServer } from './no-server';
import { ResourceList } from './resource-list';

// Typed routes can't see these template paths, so they're built as Href casts in one place.
const listHref = (key: string) => `/${key}` as Href;
const detailHref = (key: string, id: number) => `/${key}/${id}` as Href;
const newHref = (key: string) => `/${key}/new` as Href;
const editHref = (key: string, id: number) => `/${key}/edit/${id}` as Href;

type AnyDef = HostDef<HostItem, object>;
type Ctx = { serverId: string; session: NpmSession };

function useHostResource<T extends HostItem, I extends object>(def: HostDef<T, I>, ctx: Ctx) {
  const { serverId, session } = ctx;
  const query = useResourceList(serverId, def.key, () => def.api.list(session));
  const toggle = useToggleResource<T>(serverId, def.key, (id, on) =>
    def.api.setEnabled(session, id, on),
  );
  const remove = useDeleteResource<T>(
    serverId,
    def.key,
    (id) => def.api.remove(session, id),
    def.singular,
  );
  const confirmRemove = (item: T, after?: () => void) =>
    confirmDelete(
      `Delete ${def.title(item)}?`,
      `The ${def.singular} is removed from the server. This cannot be undone.`,
      () => {
        after?.();
        remove.mutate(item.id);
      },
    );
  return { query, toggle, remove, confirmRemove };
}

/** Wraps a screen body so it only renders with an active server. */
function WithServer({ children }: { children: (ctx: Ctx) => React.ReactNode }) {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return <>{children({ serverId: active.server.id, session: active.session })}</>;
}

export function HostListScreen<T extends HostItem, I extends object>({
  def,
}: {
  def: HostDef<T, I>;
}) {
  return (
    <WithServer>
      {(ctx) => <HostList key={ctx.serverId} def={def as unknown as AnyDef} ctx={ctx} />}
    </WithServer>
  );
}

function HostList({ def, ctx }: { def: AnyDef; ctx: Ctx }) {
  const theme = useTheme();
  const { query, toggle, confirmRemove } = useHostResource(def, ctx);
  const { Detail } = def;
  return (
    <ResourceList
      query={query}
      accessors={def.accessors}
      describe={def.describe}
      onToggle={(h, enabled) => toggle.mutate({ id: h.id, enabled })}
      actionsFor={(h, clear) => [
        {
          label: h.enabled ? 'Disable' : 'Enable',
          color: h.enabled ? theme.warning : theme.success,
          onPress: () => toggle.mutate({ id: h.id, enabled: !h.enabled }),
        },
        { label: 'Delete', color: theme.danger, onPress: () => confirmRemove(h, clear) },
      ]}
      renderDetail={(h, clear) => (
        <Detail
          item={h}
          onToggle={(enabled) => toggle.mutate({ id: h.id, enabled })}
          onEdit={() => router.push(editHref(def.key, h.id))}
          onDelete={() => confirmRemove(h, clear)}
          onLogs={() => router.push(hostLogsHref(def.hostType, h.id, def.title(h)))}
        />
      )}
      detailHref={(id) => detailHref(def.key, id)}
      newHref={newHref(def.key)}
      newLabel={`Add ${def.singular}`}
      noun={def.noun}
      searchPlaceholder={def.searchPlaceholder}
    />
  );
}

export function HostDetailScreen<T extends HostItem, I extends object>({
  def,
}: {
  def: HostDef<T, I>;
}) {
  return (
    <WithServer>{(ctx) => <HostDetail def={def as unknown as AnyDef} ctx={ctx} />}</WithServer>
  );
}

function HostDetail({ def, ctx }: { def: AnyDef; ctx: Ctx }) {
  const theme = useTheme();
  useLeaveOnServerSwitch(listHref(def.key));
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { query, toggle, confirmRemove } = useHostResource(def, ctx);
  const item = query.data?.find((h) => h.id === id);
  const { Detail } = def;

  if (query.isLoading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (query.error && !query.data)
    return (
      <ErrorView
        error={query.error}
        actions={[{ label: 'Retry', onPress: () => void query.refetch() }]}
      />
    );
  if (!item)
    return (
      <Text style={{ color: theme.textSecondary, padding: 16 }}>
        This {def.singular} no longer exists.
      </Text>
    );

  const edit = () => router.push(editHref(def.key, item.id));
  return (
    <>
      <Stack.Screen
        options={{
          title: def.title(item),
          headerRight: () => (
            <Pressable onPress={edit} accessibilityRole="button" hitSlop={10}>
              <Text style={{ color: theme.tint, fontSize: 17 }}>Edit</Text>
            </Pressable>
          ),
        }}
      />
      <Detail
        item={item}
        onToggle={(enabled) => toggle.mutate({ id: item.id, enabled })}
        onEdit={edit}
        onDelete={() => confirmRemove(item, () => goBackOr(listHref(def.key)))}
        onLogs={() => router.push(hostLogsHref(def.hostType, item.id, def.title(item)))}
      />
      <StaleNotice error={query.error} onRetry={() => void query.refetch()} />
    </>
  );
}

export function HostFormScreen<T extends HostItem, I extends object>({
  def,
  mode,
}: {
  def: HostDef<T, I>;
  mode: 'new' | 'edit';
}) {
  return (
    <WithServer>
      {(ctx) => <HostFormBody def={def as unknown as AnyDef} ctx={ctx} mode={mode} />}
    </WithServer>
  );
}

function HostFormBody({ def, ctx, mode }: { def: AnyDef; ctx: Ctx; mode: 'new' | 'edit' }) {
  useLeaveOnServerSwitch(listHref(def.key));
  const params = useLocalSearchParams<{ id?: string }>();
  const { query } = useHostResource(def, ctx);
  const save = useSaveResource<unknown, object>(
    ctx.serverId,
    (body) => def.api.create(ctx.session, body),
    (id, body) => def.api.update(ctx.session, id, body),
  );
  const { Form } = def;
  const id = mode === 'edit' ? Number(params.id) : undefined;
  const item = id !== undefined ? query.data?.find((h) => h.id === id) : undefined;

  if (mode === 'edit') {
    if (query.isLoading) return <ActivityIndicator style={{ marginTop: 40 }} />;
    // Only when there's nothing to edit: a failed background refresh must not discard typed input.
    if (query.error && !query.data)
      return (
        <ErrorView
          error={query.error}
          actions={[{ label: 'Retry', onPress: () => void query.refetch() }]}
        />
      );
    if (!item) return <Text style={{ padding: 16 }}>This {def.singular} no longer exists.</Text>;
  }
  return (
    <Form
      key={item?.id ?? 'new'}
      serverId={ctx.serverId}
      session={ctx.session}
      item={item}
      save={(body) => save.mutateAsync({ id, body })}
      onDone={() => goBackOr(listHref(def.key))}
    />
  );
}
