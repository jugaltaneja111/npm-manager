import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { MAX_LOG_LINES, tailLog, type LogSource } from '@/api/logs';
import type { NpmSession } from '@/api/session';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { filterLines, formatBytes, lineTone, logQueryKey, logsUnavailableReason } from '@/lib/logs';

import { ErrorView } from './error-view';
import { Segmented } from './form-controls';
import { Icon } from './icon';
import { BoxInput, SwitchItem } from './web-form';

const LIVE_INTERVAL_MS = 5000;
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

/**
 * Tail of an NPM log (2.16+): NPM's own logs, or one host's access / error log. Newest lines sit
 * at the bottom like `tail`; the list starts scrolled there. "Live" refetches every 5 s.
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

  const query = useQuery({
    queryKey: logQueryKey(serverId, source, Number(lines)),
    queryFn: () => tailLog(session, source, Number(lines)),
    refetchInterval: live ? LIVE_INTERVAL_MS : false,
    placeholderData: keepPreviousData,
  });
  const all = query.data?.lines ?? [];
  const shown = filterLines(all, search);
  const unavailable = logsUnavailableReason(query.error);

  return (
    <View style={[styles.fill, { backgroundColor: theme.background }]}>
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
            onChange={(type) => setSource({ type })}
            accessibilityLabel="Log"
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
            <SwitchItem label="Live" value={live} onChange={setLive} inline />
          </View>
        </View>
        {query.data && (
          <Text style={[styles.status, { color: theme.textSecondary }]}>
            {search.trim() ? `${shown.length} of ${all.length} lines` : `${all.length} lines`}
            {query.data.exists ? ` · file ${formatBytes(query.data.size)}` : ''}
            {query.data.truncated ? ' · only the end of a very large file was read' : ''}
            {live ? ' · live' : ''}
          </Text>
        )}
      </View>

      {unavailable ? (
        <Text style={[styles.message, { color: theme.textSecondary }]}>{unavailable}</Text>
      ) : query.error ? (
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
      ) : shown.length === 0 ? (
        <Text style={[styles.message, { color: theme.textSecondary }]}>
          {search.trim() ? 'No lines match the filter.' : 'The log is empty.'}
        </Text>
      ) : (
        <FlatList
          // Inverted so it opens at the newest line; the data is reversed to keep reading order.
          inverted
          data={[...shown].reverse()}
          keyExtractor={(_, i) => String(shown.length - i)}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          style={[styles.log, { borderTopColor: theme.inputBorder }]}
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
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  controls: {
    padding: Spacing.three,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  live: { minWidth: 96 },
  status: { fontSize: 13 },
  message: { fontSize: 15, padding: Spacing.four, textAlign: 'center' },
  loading: { marginTop: Spacing.four },
  log: { flex: 1, borderTopWidth: StyleSheet.hairlineWidth },
  logContent: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  line: {
    fontFamily: Fonts?.mono,
    fontSize: 12,
    lineHeight: 17,
    paddingVertical: 3,
  },
});
