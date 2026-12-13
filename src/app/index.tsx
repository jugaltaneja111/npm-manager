import { router, Stack, type Href } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { TwoFactorRequiredError } from '@/api/errors';
import { HOST_TYPES, type HostType } from '@/api/hosts';
import type { NpmSession } from '@/api/session';
import { Badge } from '@/components/badge';
import { ErrorView } from '@/components/error-view';
import { Button } from '@/components/form-controls';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useDashboard } from '@/hooks/use-dashboard';
import { useIsWide } from '@/hooks/use-is-wide';
import { useActiveSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { useTwoFactorPrompt } from '@/hooks/use-two-factor';
import { EXPIRY_WARNING_DAYS, type HostCounts, type OfflineHost } from '@/lib/dashboard';
import { HOST_TYPE_ROUTES, SECTIONS } from '@/lib/sections';
import { useServers, type Server } from '@/store/servers';
import { Icon } from '@/components/icon';

/** A broken shared config can take every host down; don't bury the rest of the dashboard. */
const MAX_OFFLINE_SHOWN = 5;

export default function DashboardScreen() {
  const theme = useTheme();
  const hydrated = useServers((s) => s.hydrated);
  const active = useActiveSession();

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={() => router.push('/servers')}
              accessibilityRole="button"
              accessibilityLabel="Servers"
              accessibilityHint="Switch or manage NPM servers"
              hitSlop={10}>
              <Icon name="servers" color={theme.tint} size={22} />
            </Pressable>
          ),
        }}
      />
      {!hydrated ? (
        <ActivityIndicator style={styles.loading} />
      ) : active ? (
        <Dashboard key={active.server.id} server={active.server} session={active.session} />
      ) : (
        <EmptyState />
      )}
    </>
  );
}

function EmptyState() {
  const theme = useTheme();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}>
      <Text style={[styles.emptyTitle, { color: theme.text }]}>No server yet</Text>
      <Text style={[styles.muted, { color: theme.textSecondary }]}>
        Add your Nginx Proxy Manager with its LAN IP, Tailscale IP or HTTPS address and the email
        and password you log in with.
      </Text>
      <Button label="Add server" onPress={() => router.push('/servers/new')} />
    </ScrollView>
  );
}

function Dashboard({ server, session }: { server: Server; session: NpmSession }) {
  const theme = useTheme();
  const wide = useIsWide();
  const promptTwoFactor = useTwoFactorPrompt();
  const { counts, offline, certificateCount, expiring, error, isLoading, isRefetching, refetch } =
    useDashboard(server.id, session);

  const errorActions =
    error instanceof TwoFactorRequiredError
      ? [
          {
            label: 'Enter code',
            onPress: async () => {
              const token = await promptTwoFactor(server.baseUrl, error.challengeToken);
              if (token) {
                await session.saveToken(token);
                void refetch();
              }
            },
          },
        ]
      : [
          { label: 'Retry', onPress: () => void refetch() },
          {
            label: 'Edit server',
            onPress: () => router.push({ pathname: '/servers/[id]', params: { id: server.id } }),
          },
        ];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
      }>
      {error ? <ErrorView error={error} actions={errorActions} /> : null}
      {isLoading && <ActivityIndicator style={styles.loading} />}

      <NeedsAttention hosts={offline} />

      <View style={styles.grid}>
        {(Object.keys(HOST_TYPES) as HostType[]).map((type) => (
          <HostCard
            key={type}
            label={HOST_TYPES[type].label}
            counts={counts[type]}
            onPress={() => router.push(HOST_TYPE_ROUTES[type])}
          />
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
        <Pressable
          onPress={() => router.push('/certificates')}
          accessibilityRole="button"
          accessibilityHint="Opens certificates"
          hitSlop={{ top: Spacing.three, left: Spacing.three, right: Spacing.three }}
          style={({ pressed }) => [styles.certHeader, pressed && styles.pressed]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: theme.textSecondary }]}>
              SSL certificates{certificateCount !== null ? ` · ${certificateCount}` : ''}
            </Text>
            <Icon name="chevron" size={14} color={theme.textSecondary} />
          </View>
          {expiring === null ? (
            <Text style={[styles.muted, { color: theme.textSecondary }]}>…</Text>
          ) : expiring.length === 0 ? (
            <Text style={[styles.muted, { color: theme.success }]}>
              None expiring in the next {EXPIRY_WARNING_DAYS} days
            </Text>
          ) : null}
        </Pressable>
        {expiring?.map((c) => {
          const name = c.nice_name || c.domain_names.join(', ');
          const left =
            c.daysLeft < 0
              ? 'Expired'
              : c.daysLeft === 0
                ? 'Expires today'
                : `${c.daysLeft} day${c.daysLeft === 1 ? '' : 's'} left`;
          return (
            <Pressable
              key={c.id}
              onPress={() => router.push({ pathname: '/certificates/[id]', params: { id: c.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${name}, ${left}`}
              accessibilityHint="Opens the certificate"
              style={({ pressed }) => [styles.itemRow, pressed && styles.pressed]}>
              <View style={styles.itemText}>
                <Text style={[styles.itemName, { color: theme.text }]} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={[styles.muted, { color: theme.textSecondary }]} numberOfLines={1}>
                  {c.domain_names.join(', ')}
                </Text>
              </View>
              <Badge tone={c.daysLeft < 0 ? 'danger' : 'warning'} label={left} />
            </Pressable>
          );
        })}
      </View>

      {!wide && (
        <View style={[styles.card, styles.more, { backgroundColor: theme.backgroundElement }]}>
          {SECTIONS.filter((x) =>
            ['/access-lists', '/audit-log', '/logs', '/settings'].includes(x.match),
          ).map((x, i) => (
            <Pressable
              key={x.match}
              onPress={() => router.push(x.href)}
              accessibilityRole="button"
              style={[
                styles.moreRow,
                i > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: theme.backgroundSelected,
                },
              ]}>
              <Icon name={x.icon} size={20} color={theme.tint} />
              <Text style={[styles.moreText, { color: theme.text }]}>{x.label}</Text>
              <Icon name="chevron" size={14} color={theme.textSecondary} />
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

/** Enabled hosts that nginx couldn't load, with its error; tapping opens the host. */
function NeedsAttention({ hosts }: { hosts: OfflineHost[] }) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  if (!hosts.length) return null;
  const shown = expanded ? hosts : hosts.slice(0, MAX_OFFLINE_SHOWN);
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <Text style={[styles.cardTitle, { color: theme.danger }]} accessibilityRole="header">
        Needs attention · {hosts.length}
      </Text>
      {shown.map((h) => (
        <Pressable
          key={`${h.type}-${h.id}`}
          // Typed routes can't see this template path.
          onPress={() => router.push(`${HOST_TYPE_ROUTES[h.type]}/${h.id}` as Href)}
          accessibilityRole="button"
          accessibilityLabel={`${h.title}, ${HOST_TYPES[h.type].label}, offline${h.error ? `, ${h.error}` : ''}`}
          accessibilityHint="Opens the host"
          style={({ pressed }) => [styles.itemRow, pressed && styles.pressed]}>
          <View style={styles.itemText}>
            <Text style={[styles.itemName, { color: theme.text }]} numberOfLines={1}>
              {h.title}
            </Text>
            <Text style={[styles.muted, { color: theme.textSecondary }]} numberOfLines={2}>
              {h.error ?? HOST_TYPES[h.type].label}
            </Text>
          </View>
          <Badge tone="danger" label="Offline" />
        </Pressable>
      ))}
      {hosts.length > shown.length && (
        <Pressable onPress={() => setExpanded(true)} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.stat, { color: theme.tint }]}>
            Show {hosts.length - shown.length} more
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function HostCard({
  label,
  counts,
  onPress,
}: {
  label: string;
  counts: HostCounts | null;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const summary = counts
    ? `${counts.total} total, ${counts.enabled} enabled, ${counts.disabled} disabled, ${counts.offline} offline`
    : 'loading';
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.card,
        styles.hostCard,
        { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.7 : 1 },
      ]}
      accessible
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${label}: ${summary}`}
      accessibilityHint={onPress ? `Opens ${label.toLowerCase()}` : undefined}>
      <View style={styles.cardHeader}>
        <Text style={[styles.cardTitle, { color: theme.textSecondary }]}>{label}</Text>
        {onPress && <Icon name="chevron" size={14} color={theme.textSecondary} />}
      </View>
      <Text style={[styles.bigNumber, { color: theme.text }]}>{counts?.total ?? '–'}</Text>
      {counts && (
        <View style={styles.stats}>
          <Stat label="on" value={counts.enabled} color={theme.success} />
          <Stat label="off" value={counts.disabled} color={theme.textSecondary} />
          {counts.offline > 0 && (
            <Stat label="offline" value={counts.offline} color={theme.danger} />
          )}
        </View>
      )}
    </Pressable>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <Text style={[styles.stat, { color }]}>
      {value} {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.three,
    gap: Spacing.three,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  loading: { marginTop: Spacing.four },
  emptyTitle: { fontSize: 22, fontWeight: '700' },
  muted: { fontSize: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  card: { borderRadius: 14, padding: Spacing.three, gap: Spacing.one },
  hostCard: { flexGrow: 1, flexBasis: 150 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 13, fontWeight: '600' },
  bigNumber: { fontSize: 34, fontWeight: '700' },
  stats: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  stat: { fontSize: 13, fontWeight: '600' },
  more: { paddingVertical: 0, paddingHorizontal: 0, gap: 0 },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    minHeight: 48,
  },
  moreText: { flex: 1, fontSize: 17 },
  pressed: { opacity: 0.6 },
  certHeader: { gap: Spacing.one },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  itemText: { flex: 1 },
  itemName: { fontSize: 15, fontWeight: '600' },
});
