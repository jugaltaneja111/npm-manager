import { useRef } from 'react';
import { Pressable, StyleSheet, Switch, Text, View, type ColorValue } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type RowStatus = 'online' | 'offline' | 'disabled' | 'none';

export type RowAction = { label: string; color: ColorValue; onPress: () => void };

export type RowDescription = {
  title: string;
  /** Number of further names (e.g. extra domains), shown as "+N". */
  extra?: number;
  subtitle?: string;
  badges?: React.ReactNode;
  status: RowStatus;
  /** Present for toggleable items. */
  enabled?: boolean;
  /** Spoken summary for VoiceOver/TalkBack. */
  a11ySummary?: string;
};

/**
 * List row shared by every resource: status dot, title/subtitle/badges, optional enable switch,
 * and swipe-left actions.
 */
export function ResourceRow({
  row,
  selected,
  onPress,
  onToggle,
  actions,
}: {
  row: RowDescription;
  selected?: boolean;
  onPress: () => void;
  onToggle?: (enabled: boolean) => void;
  actions: RowAction[];
}) {
  const theme = useTheme();
  const swipe = useRef<SwipeableMethods>(null);
  const dot =
    row.status === 'online'
      ? theme.success
      : row.status === 'offline'
        ? theme.danger
        : row.status === 'disabled'
          ? theme.textSecondary
          : null;
  const dim = row.status === 'disabled';

  return (
    <Swipeable
      ref={swipe}
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={() => (
        <View style={styles.actions}>
          {actions.map((a) => (
            <Pressable
              key={a.label}
              onPress={() => {
                swipe.current?.close();
                a.onPress();
              }}
              accessibilityRole="button"
              accessibilityLabel={`${a.label} ${row.title}`}
              style={[styles.action, { backgroundColor: a.color }]}>
              <Text style={styles.actionText}>{a.label}</Text>
            </Pressable>
          ))}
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
          accessibilityLabel={
            row.a11ySummary ??
            `${row.title}${row.extra ? ` and ${row.extra} more` : ''}${row.subtitle ? `, ${row.subtitle}` : ''}`
          }
          accessibilityHint="Shows details. Swipe left for more actions.">
          {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
          <View style={styles.text}>
            <Text
              style={[styles.title, { color: dim ? theme.textSecondary : theme.text }]}
              numberOfLines={1}>
              {row.title}
              {!!row.extra && <Text style={{ color: theme.textSecondary }}> +{row.extra}</Text>}
            </Text>
            {row.subtitle && (
              <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
                {row.subtitle}
              </Text>
            )}
            {row.badges && <View style={styles.badges}>{row.badges}</View>}
          </View>
        </Pressable>
        {onToggle && row.enabled !== undefined && (
          <Switch
            value={row.enabled}
            onValueChange={onToggle}
            accessibilityLabel={`${row.title} enabled`}
          />
        )}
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
  subtitle: { fontSize: 14 },
  badges: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center', flexWrap: 'wrap' },
  actions: { flexDirection: 'row' },
  action: { width: 84, justifyContent: 'center', alignItems: 'center' },
  actionText: { color: '#fff', fontWeight: '600', fontSize: 15 },
});
