import { router, Stack, type Href } from 'expo-router';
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
import type { UseQueryResult } from '@tanstack/react-query';

import { Spacing } from '@/constants/theme';
import { useHasDetailPane } from '@/hooks/use-is-wide';
import { useTheme } from '@/hooks/use-theme';
import {
  filterAndSort,
  type FilterAccessors,
  type SslFilter,
  type StatusFilter,
} from '@/lib/resource-filter';

import { ErrorView } from './error-view';
import { Segmented } from './form-controls';
import { Icon } from './icon';
import { ResourceRow, type RowAction, type RowDescription } from './resource-row';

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

export type ResourceListProps<T extends { id: number }> = {
  query: UseQueryResult<T[]>;
  accessors: FilterAccessors<T>;
  describe: (item: T) => RowDescription;
  actionsFor: (item: T, clearSelection: () => void) => RowAction[];
  onToggle?: (item: T, enabled: boolean) => void;
  /** Right-hand pane on iPad, when there's room for it. */
  renderDetail: (item: T, clearSelection: () => void) => React.ReactNode;
  detailHref: (id: number) => Href;
  newHref?: Href;
  newLabel: string;
  noun: string;
  searchPlaceholder: string;
};

/**
 * Search (native header search bar), status/SSL filters when the resource supports them, pull to
 * refresh, swipe rows, and on iPad a list + detail split.
 */
export function ResourceList<T extends { id: number }>(props: ResourceListProps<T>) {
  const { query, accessors, describe, actionsFor, onToggle, renderDetail } = props;
  const theme = useTheme();
  const split = useHasDetailPane();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [ssl, setSsl] = useState<SslFilter>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const clearSelection = () => setSelectedId(null);

  const all = query.data;
  const items = useMemo(
    () => (all ? filterAndSort(all, accessors, { search, status, ssl }) : []),
    [all, accessors, search, status, ssl],
  );
  // On iPad keep something selected so the detail pane isn't empty.
  const selected =
    (selectedId !== null && all?.find((h) => h.id === selectedId)) ||
    (split ? items[0] : undefined);

  const open = (id: number) => (split ? setSelectedId(id) : router.push(props.detailHref(id)));

  const list = (
    <FlatList
      data={items}
      keyExtractor={(h) => String(h.id)}
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="on-drag"
      style={{ backgroundColor: theme.background }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
      ListHeaderComponent={
        <View style={styles.filters}>
          {accessors.enabled && (
            <Segmented
              options={STATUS}
              value={status}
              onChange={setStatus}
              accessibilityLabel="Status filter"
            />
          )}
          {accessors.hasSsl && (
            <Segmented
              options={SSL}
              value={ssl}
              onChange={setSsl}
              accessibilityLabel="SSL filter"
            />
          )}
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
            {all?.length
              ? `No ${props.noun} match.`
              : `No ${props.noun} yet.${props.newHref ? ' Tap + to add one.' : ''}`}
          </Text>
        ) : undefined
      }
      renderItem={({ item }) => (
        <ResourceRow
          row={describe(item)}
          selected={split && selected?.id === item.id}
          onPress={() => open(item.id)}
          onToggle={onToggle ? (on) => onToggle(item, on) : undefined}
          actions={actionsFor(item, clearSelection)}
        />
      )}
    />
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: props.searchPlaceholder,
            hideWhenScrolling: false,
            autoCapitalize: 'none',
            onChangeText: (e) => setSearch(e.nativeEvent.text),
          },
          headerRight: props.newHref
            ? () => (
                <Pressable
                  onPress={() => router.push(props.newHref!)}
                  accessibilityRole="button"
                  accessibilityLabel={props.newLabel}
                  hitSlop={10}>
                  <Icon name="add" color={theme.tint} />
                </Pressable>
              )
            : undefined,
        }}
      />
      {split ? (
        <View style={styles.split}>
          <View style={[styles.listPane, { borderRightColor: theme.backgroundSelected }]}>
            {list}
          </View>
          <View style={styles.detailPane}>
            {selected ? (
              <View key={selected.id} style={styles.detailPane}>
                {renderDetail(selected, clearSelection)}
              </View>
            ) : (
              <Text style={[styles.empty, { color: theme.textSecondary }]}>
                {all?.length ? 'Select an item' : ''}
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
  empty: {
    fontSize: 15,
    textAlign: 'center',
    marginTop: Spacing.five,
    paddingHorizontal: Spacing.three,
  },
  split: { flex: 1, flexDirection: 'row' },
  listPane: { width: 380, borderRightWidth: StyleSheet.hairlineWidth },
  detailPane: { flex: 1 },
});
