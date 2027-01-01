import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { MAX_LOG_LINES, tailLog, type LogLevel, type LogSource } from '@/api/logs';
import type { NpmSession } from '@/api/session';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { filterLines, formatBytes, lineTone, logQueryKey, logsUnavailableReason } from '@/lib/logs';

import { ErrorView, StaleNotice } from './error-view';
import { Segmented } from './form-controls';
import { Icon } from './icon';
import { BoxInput } from './web-form';

const LIVE_INTERVAL_MS = 5000;
const SEARCH_DEBOUNCE_MS = 300;
const LINE_OPTIONS = [
  { value: '200' as const, label: 'Last 200' },
  { value: String(MAX_LOG_LINES) as '1000', label: `Last ${MAX_LOG_LINES}` },
];
const NPM_SOURCES = [
  { value: 'system' as const, label: 'System' },
  { value: 'letsencrypt' as const, label: "Let's Encrypt" },
];
const CHANNELS = [
  { value: 'access' as const, label: 'Access' },
  { value: 'error' as const, label: 'Error' },
];
const LEVEL_OPTIONS = [
  { value: 'all' as const, label: 'Any' },
  { value: 'ERROR' as const, label: 'Error' },
  { value: 'WARN' as const, label: 'Warn' },
  { value: 'INFO' as const, label: 'Info' },
];

/**
 * Tail of an NPM log (2.16+): NPM's own logs, or one host's access / error log. Newest line
 * first, below the pinned controls. "Live" refetches every 5 s.
 */
export function LogViewer({
  serverId,
  session,
  initialSource,
  title,
}: {
  serverId: string;
  session: NpmSession;
  initialSource: LogSource;
  title: string;
}) {
  const theme = useTheme();
  const [source, setSource] = useState<LogSource>(initialSource);
  const [lines, setLines] = useState<'200' | '1000'>('200');
  const [live, setLive] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [level, setLevel] = useState<'all' | LogLevel>('all');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [search]);

  const query = useQuery({
    queryKey: logQueryKey(
      serverId,
      source,
      Number(lines),
      debouncedSearch,
      source.type === 'system' && level !== 'all' ? level : '',
    ),
    queryFn: () =>
      tailLog(session, source, Number(lines), {
        search: debouncedSearch || undefined,
        level: source.type === 'system' && level !== 'all' ? level : undefined,
      }),
    refetchInterval: live ? LIVE_INTERVAL_MS : false,
    placeholderData: keepPreviousData,
  });
  const all = query.data?.lines ?? [];
  const shown = filterLines(all, search);
  const unavailable = logsUnavailableReason(query.error);
  const showLines = !unavailable && shown.length > 0;

  const controls = (
    <View
      style={[
        styles.controlsBar,
        { backgroundColor: theme.background, borderBottomColor: theme.inputBorder },
      ]}>
      <View style={styles.controls}>
        {source.type === 'host' ? (
          <Segmented
            options={CHANNELS}
            value={source.channel}
            onChange={(channel) => setSource({ ...source, channel })}
            accessibilityLabel="Log"
          />
        ) : (
          <Segmented
            options={NPM_SOURCES}
            value={source.type}
            onChange={(type) => {
              setSource({ type });
              if (type !== 'system') setLevel('all');
            }}
            accessibilityLabel="Log"
          />
        )}
        {source.type === 'system' && (
          <Segmented
            options={LEVEL_OPTIONS}
            value={level}
            onChange={setLevel}
            accessibilityLabel="Level"
          />
        )}
        <BoxInput
          value={search}
          onChangeText={setSearch}
          placeholder="Filter lines, e.g. 502 or an IP"
          accessibilityLabel="Filter lines"
          clearButtonMode="while-editing"
          returnKeyType="search"
        />
        <View style={styles.row}>
          <View style={styles.fill}>
            <Segmented
              options={LINE_OPTIONS}
              value={lines}
              onChange={setLines}
              accessibilityLabel="Lines"
            />
          </View>
          <View style={styles.live}>
            <Text style={[styles.liveLabel, { color: theme.text }]}>Live</Text>
            <Switch
              value={live}
              onValueChange={setLive}
              accessibilityLabel="Live"
              accessibilityHint="Refreshes every 5 seconds"
            />
          </View>
        </View>
        {query.data && (
          <Text style={[styles.status, { color: theme.textSecondary }]}>
            {search.trim() ? `${shown.length} of ${all.length} lines` : `${all.length} lines`}
            {query.data.exists ? ` · file ${formatBytes(query.data.size)}` : ''}
            {query.data.truncated ? ' · only the end of a very large file was read' : ''}
            {all.length > 1 ? ' · newest first' : ''}
            {live ? ' · live' : ''}
          </Text>
        )}
      </View>
    </View>
  );

  const empty = unavailable ? (
    <Text style={[styles.message, { color: theme.textSecondary }]}>{unavailable}</Text>
  ) : query.error && !query.data ? (
    <View style={styles.controls}>
      <ErrorView
        error={query.error}
        actions={[{ label: 'Retry', onPress: () => void query.refetch() }]}
      />
    </View>
  ) : query.isLoading ? (
    <ActivityIndicator style={styles.loading} />
  ) : query.data && !query.data.exists ? (
    <Text style={[styles.message, { color: theme.textSecondary }]}>
      Nothing has been logged here yet.
    </Text>
  ) : (
    <Text style={[styles.message, { color: theme.textSecondary }]}>
      {search.trim() ? 'No lines match the filter.' : 'The log is empty.'}
    </Text>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <Pressable
              onPress={() => void query.refetch()}
              accessibilityRole="button"
              accessibilityLabel="Refresh logs"
              hitSlop={10}>
              {query.isFetching ? (
                <ActivityIndicator />
              ) : (
                <Icon name="refresh" color={theme.tint} size={22} />
              )}
            </Pressable>
          ),
        }}
      />
      {/*
        One scrolling list, so iOS places it below the (translucent, large-title) header; the
        controls are its pinned header. Newest line first, so Live updates appear at the top.
      */}
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        data={showLines ? [...shown].reverse() : []}
        keyExtractor={(_, i) => String(shown.length - i)}
        ListHeaderComponent={controls}
        stickyHeaderIndices={[0]}
        ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.logContent}
        renderItem={({ item }) => {
          const tone = lineTone(item);
          return (
            <Text selectable style={[styles.line, { color: tone ? theme[tone] : theme.text }]}>
              {item}
            </Text>
          );
        }}
      />
      {query.error && query.data && !unavailable ? (
        <StaleNotice error={query.error} onRetry={() => void query.refetch()} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  controlsBar: { borderBottomWidth: StyleSheet.hairlineWidth },
  controls: {
    padding: Spacing.three,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  live: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexShrink: 0 },
  liveLabel: { fontSize: 16 },
  status: { fontSize: 13 },
  message: { fontSize: 15, padding: Spacing.four, textAlign: 'center' },
  loading: { marginTop: Spacing.four },
  logContent: { paddingBottom: Spacing.four },
  line: {
    fontFamily: Fonts?.mono,
    fontSize: 12,
    lineHeight: 17,
    paddingVertical: 3,
    paddingHorizontal: Spacing.three,
  },
});
