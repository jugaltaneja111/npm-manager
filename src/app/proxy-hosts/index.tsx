import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { NpmSession } from '@/api/session';
import { ErrorView } from '@/components/error-view';
import { Segmented } from '@/components/form-controls';
import { NoServer } from '@/components/no-server';
import { ProxyHostDetail } from '@/components/proxy-host-detail';
import { ProxyHostRow } from '@/components/proxy-host-row';
import { Spacing } from '@/constants/theme';
import { useIsWide } from '@/hooks/use-is-wide';
import {
  confirmDeleteHost,
  useDeleteProxyHost,
  useProxyHosts,
  useToggleProxyHost,
} from '@/hooks/use-proxy-hosts';
import { useActiveSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import {
  filterProxyHosts,
  sortProxyHosts,
  type SslFilter,
  type StatusFilter,
} from '@/lib/proxy-host-form';

const STATUS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'enabled', label: 'Enabled' },
  { value: 'disabled', label: 'Disabled' },
];
const SSL: { value: SslFilter; label: string }[] = [
  { value: 'all', label: 'Any' },
  { value: 'ssl', label: 'SSL' },
  { value: 'none', label: 'No SSL' },
];

export default function ProxyHostsScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return (
    <ProxyHostsList key={active.server.id} serverId={active.server.id} session={active.session} />
  );
}

function ProxyHostsList({ serverId, session }: { serverId: string; session: NpmSession }) {
  const theme = useTheme();
  const wide = useIsWide();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [ssl, setSsl] = useState<SslFilter>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const query = useProxyHosts(serverId, session);
  const toggle = useToggleProxyHost(serverId, session);
  const remove = useDeleteProxyHost(serverId, session);

  const all = query.data;
  const hosts = useMemo(
    () => (all ? sortProxyHosts(filterProxyHosts(all, { search, status, ssl })) : []),
    [all, search, status, ssl],
  );
  // On iPad keep a host selected so the detail pane isn't empty.
  const selected =
    (selectedId !== null && all?.find((h) => h.id === selectedId)) || (wide ? hosts[0] : undefined);

  const open = (id: number) =>
    wide ? setSelectedId(id) : router.push({ pathname: '/proxy-hosts/[id]', params: { id } });
  const edit = (id: number) => router.push({ pathname: '/proxy-hosts/edit/[id]', params: { id } });
  const del = (id: number) => {
    const host = all?.find((h) => h.id === id);
    if (host)
      confirmDeleteHost(host, () => {
        if (selectedId === id) setSelectedId(null);
        remove.mutate(id);
      });
  };

  const list = (
    <FlatList
      data={hosts}
      keyExtractor={(h) => String(h.id)}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
      ListHeaderComponent={
        <View style={styles.filters}>
          <Segmented
            options={STATUS}
            value={status}
            onChange={setStatus}
            accessibilityLabel="Status filter"
          />
          <Segmented options={SSL} value={ssl} onChange={setSsl} accessibilityLabel="SSL filter" />
          {query.error ? (
            <ErrorView
              error={query.error}
              actions={[{ label: 'Retry', onPress: () => void query.refetch() }]}
            />
          ) : null}
          {query.isLoading && <ActivityIndicator style={styles.loading} />}
        </View>
      }
      ListEmptyComponent={
        query.data ? (
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            {all?.length ? 'No proxy hosts match.' : 'No proxy hosts yet. Tap + to add one.'}
          </Text>
        ) : null
      }
      renderItem={({ item }) => (
        <ProxyHostRow
          host={item}
          selected={wide && selected?.id === item.id}
          onPress={() => open(item.id)}
          onToggle={(enabled) => toggle.mutate({ id: item.id, enabled })}
          onDelete={() => del(item.id)}
        />
      )}
    />
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: 'Search domains or targets',
            hideWhenScrolling: false,
            autoCapitalize: 'none',
            onChangeText: (e) => setSearch(e.nativeEvent.text),
          },
          headerRight: () => (
            <Pressable
              onPress={() => router.push('/proxy-hosts/new')}
              accessibilityRole="button"
              accessibilityLabel="Add proxy host"
              hitSlop={10}>
              <SymbolView name="plus" tintColor={theme.tint} size={22} />
            </Pressable>
          ),
        }}
      />
      {wide ? (
        <View style={styles.split}>
          <View style={[styles.listPane, { borderRightColor: theme.backgroundSelected }]}>
            {list}
          </View>
          <View style={styles.detailPane}>
            {selected ? (
              <ProxyHostDetail
                key={selected.id}
                host={selected}
                onToggle={(enabled) => toggle.mutate({ id: selected.id, enabled })}
                onEdit={() => edit(selected.id)}
                onDelete={() => del(selected.id)}
              />
            ) : (
              <Text style={[styles.empty, { color: theme.textSecondary }]}>
                Select a proxy host
              </Text>
            )}
          </View>
        </View>
      ) : (
        list
      )}
    </>
  );
}

const styles = StyleSheet.create({
  filters: { padding: Spacing.three, gap: Spacing.two },
  loading: { marginTop: Spacing.three },
  empty: { fontSize: 15, textAlign: 'center', marginTop: Spacing.five },
  split: { flex: 1, flexDirection: 'row' },
  listPane: { width: 380, borderRightWidth: StyleSheet.hairlineWidth },
  detailPane: { flex: 1 },
});
