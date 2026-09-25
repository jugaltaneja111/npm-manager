import { SymbolView } from 'expo-symbols';
import { useRef } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import type { ProxyHost } from '@/api/schemas';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Badge } from './badge';

export const hostTitle = (h: ProxyHost) => h.domain_names[0] ?? `Host #${h.id}`;
export const hostTarget = (h: ProxyHost) =>
  `${h.forward_scheme}://${h.forward_host}:${h.forward_port}`;

export function ProxyHostRow({
  host,
  selected,
  onPress,
  onToggle,
  onDelete,
}: {
  host: ProxyHost;
  selected?: boolean;
  onPress: () => void;
  onToggle: (enabled: boolean) => void;
  onDelete: () => void;
}) {
  const theme = useTheme();
  const swipe = useRef<SwipeableMethods>(null);
  const title = hostTitle(host);
  const extra = host.domain_names.length - 1;
  const offline = host.enabled && host.meta?.nginx_online === false;
  const ssl = host.certificate_id > 0;

  const act = (fn: () => void) => () => {
    swipe.current?.close();
    fn();
  };

  const status = !host.enabled ? 'disabled' : offline ? 'offline' : 'online';

  return (
    <Swipeable
      ref={swipe}
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={() => (
        <View style={styles.actions}>
          <Pressable
            onPress={act(() => onToggle(!host.enabled))}
            accessibilityRole="button"
            accessibilityLabel={host.enabled ? `Disable ${title}` : `Enable ${title}`}
            style={[
              styles.action,
              { backgroundColor: host.enabled ? theme.warning : theme.success },
            ]}>
            <Text style={styles.actionText}>{host.enabled ? 'Disable' : 'Enable'}</Text>
          </Pressable>
          <Pressable
            onPress={act(onDelete)}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${title}`}
            style={[styles.action, { backgroundColor: theme.danger }]}>
            <Text style={styles.actionText}>Delete</Text>
          </Pressable>
        </View>
      )}>
      <View
        style={[
          styles.row,
          {
            backgroundColor: selected ? theme.backgroundSelected : theme.background,
            borderBottomColor: theme.backgroundSelected,
          },
        ]}>
        <Pressable
          style={styles.main}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${title}${extra > 0 ? ` and ${extra} more` : ''}, forwards to ${hostTarget(host)}, ${status}${ssl ? ', SSL' : ''}`}
          accessibilityHint="Shows details. Swipe left for enable, disable and delete.">
          <View
            style={[
              styles.dot,
              {
                backgroundColor: !host.enabled
                  ? theme.textSecondary
                  : offline
                    ? theme.danger
                    : theme.success,
              },
            ]}
          />
          <View style={styles.text}>
            <Text
              style={[styles.title, { color: host.enabled ? theme.text : theme.textSecondary }]}
              numberOfLines={1}>
              {title}
              {extra > 0 && <Text style={{ color: theme.textSecondary }}> +{extra}</Text>}
            </Text>
            <Text style={[styles.target, { color: theme.textSecondary }]} numberOfLines={1}>
              → {hostTarget(host)}
            </Text>
            <View style={styles.badges}>
              {ssl && (
                <View style={styles.inline}>
                  <SymbolView name="lock.fill" size={12} tintColor={theme.success} />
                  <Text style={[styles.small, { color: theme.success }]}>SSL</Text>
                </View>
              )}
              {host.access_list && (
                <Text style={[styles.small, { color: theme.textSecondary }]}>
                  🔒 {host.access_list.name}
                </Text>
              )}
              {offline && <Badge label="Offline" tone="danger" />}
            </View>
          </View>
        </Pressable>
        <Switch
          value={host.enabled}
          onValueChange={onToggle}
          accessibilityLabel={`${title} enabled`}
        />
      </View>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.two,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 10, height: 10, borderRadius: 5 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 17, fontWeight: '600' },
  target: { fontSize: 14 },
  badges: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center', flexWrap: 'wrap' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  small: { fontSize: 12, fontWeight: '600' },
  actions: { flexDirection: 'row' },
  action: { width: 84, justifyContent: 'center', alignItems: 'center' },
  actionText: { color: '#fff', fontWeight: '600', fontSize: 15 },
});
