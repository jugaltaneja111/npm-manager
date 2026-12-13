import { Stack } from 'expo-router';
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
import { useQuery } from '@tanstack/react-query';

import { listAuditLog } from '@/api/audit-log';
import type { AuditLogEntry } from '@/api/schemas';
import type { NpmSession } from '@/api/session';
import { ErrorView } from '@/components/error-view';
import { Button } from '@/components/form-controls';
import { NoServer } from '@/components/no-server';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useActiveSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { actorName, describeEntry, entryDetails, PAGE_SIZE, searchEntries } from '@/lib/audit-log';
import { formatNpmDateTime } from '@/lib/dates';

export default function AuditLogScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return <AuditLog key={active.server.id} serverId={active.server.id} session={active.session} />;
}

function AuditLog({ serverId, session }: { serverId: string; session: NpmSession }) {
  const theme = useTheme();
  const [search, setSearch] = useState('');
  const [pages, setPages] = useState(1);
  const [expanded, setExpanded] = useState<number | null>(null);
  const query = useQuery({
    queryKey: ['server', serverId, 'audit-log'],
    queryFn: () => listAuditLog(session),
  });

  const matching = useMemo(() => searchEntries(query.data ?? [], search), [query.data, search]);
  const visible = matching.slice(0, pages * PAGE_SIZE);

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: 'Search actions, names or users',
            hideWhenScrolling: false,
            autoCapitalize: 'none',
            onChangeText: (e) => {
              setSearch(e.nativeEvent.text);
              setPages(1);
            },
          },
        }}
      />
      <FlatList
        data={visible}
        keyExtractor={(e) => String(e.id)}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            {query.error ? (
              <ErrorView
                error={query.error}
                actions={[{ label: 'Retry', onPress: () => void query.refetch() }]}
              />
            ) : null}
            {query.isLoading && <ActivityIndicator />}
            {query.data && (
              <Text style={[styles.note, { color: theme.textSecondary }]}>
                {search ? `${matching.length} of ` : ''}
                {query.data.length} most recent changes (NPM keeps the latest 100 here). Tap an
                entry for details.
              </Text>
            )}
          </View>
        }
        ListEmptyComponent={
          query.data ? (
            <Text style={[styles.note, styles.empty, { color: theme.textSecondary }]}>
              {search ? 'No entries match.' : 'No changes recorded yet.'}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Entry
            entry={item}
            expanded={expanded === item.id}
            onPress={() => setExpanded(expanded === item.id ? null : item.id)}
          />
        )}
        ListFooterComponent={
          visible.length < matching.length ? (
            <View style={styles.more}>
              <Button
                label={`Show ${Math.min(PAGE_SIZE, matching.length - visible.length)} more`}
                variant="secondary"
                onPress={() => setPages((p) => p + 1)}
              />
            </View>
          ) : undefined
        }
      />
    </>
  );
}

function Entry({
  entry,
  expanded,
  onPress,
}: {
  entry: AuditLogEntry;
  expanded: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const colors: Record<string, string> = {
    created: theme.success,
    deleted: theme.danger,
    disabled: theme.warning,
    enabled: theme.success,
    renewed: theme.tint,
  };
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={`${describeEntry(entry)} by ${actorName(entry)}, ${formatNpmDateTime(entry.created_on)}`}
      style={[styles.entry, { borderBottomColor: theme.backgroundSelected }]}>
      <View
        style={[styles.dot, { backgroundColor: colors[entry.action] ?? theme.textSecondary }]}
      />
      <View style={styles.entryText}>
        <Text style={[styles.title, { color: theme.text }]}>{describeEntry(entry)}</Text>
        <Text style={[styles.meta, { color: theme.textSecondary }]}>
          {actorName(entry)} · {formatNpmDateTime(entry.created_on)}
        </Text>
        {expanded && (
          <Text
            style={[styles.code, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            selectable>
            {entryDetails(entry)}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { maxWidth: MaxContentWidth, width: '100%', alignSelf: 'center' },
  header: { padding: Spacing.three, gap: Spacing.two },
  note: { fontSize: 13 },
  empty: { textAlign: 'center', marginTop: Spacing.four },
  entry: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  entryText: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '600' },
  meta: { fontSize: 13 },
  code: {
    fontFamily: Fonts?.mono,
    fontSize: 12,
    padding: Spacing.two,
    borderRadius: 8,
    marginTop: Spacing.one,
  },
  more: { padding: Spacing.three },
});
