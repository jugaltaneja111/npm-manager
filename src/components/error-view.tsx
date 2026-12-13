import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError, SchemaError } from '@/api/errors';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Action = { label: string; onPress: () => void };

export function ErrorView({ error, actions = [] }: { error: unknown; actions?: Action[] }) {
  const theme = useTheme();
  return (
    <View
      style={[styles.box, { backgroundColor: theme.backgroundElement }]}
      accessibilityRole="alert">
      <Text style={[styles.title, { color: theme.danger }]}>{describeError(error)}</Text>
      {error instanceof SchemaError && (
        <Text style={[styles.detail, { color: theme.textSecondary }]}>
          {error.issues.join('\n')}
        </Text>
      )}
      {actions.length > 0 && (
        <View style={styles.actions}>
          {actions.map((a) => (
            <Pressable key={a.label} onPress={a.onPress} accessibilityRole="button" hitSlop={8}>
              <Text style={[styles.action, { color: theme.tint }]}>{a.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** Bar under a detail screen whose refresh failed: what's shown is the last data we got. */
export function StaleNotice({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  if (!error) return null;
  return (
    <View
      style={[
        styles.stale,
        { backgroundColor: theme.backgroundElement, paddingBottom: insets.bottom + Spacing.two },
      ]}
      accessibilityLiveRegion="polite">
      <View style={styles.staleText}>
        <Text style={[styles.title, { color: theme.text }]}>
          Couldn’t refresh. Showing the last known details.
        </Text>
        <Text style={[styles.detail, { color: theme.textSecondary }]} numberOfLines={2}>
          {describeError(error)}
        </Text>
      </View>
      <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={8}>
        <Text style={[styles.action, { color: theme.tint }]}>Retry</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stale: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  staleText: { flex: 1, gap: 2 },
  box: { borderRadius: 12, padding: Spacing.three, gap: Spacing.two },
  title: { fontSize: 15, fontWeight: '600' },
  detail: { fontSize: 13, fontFamily: Fonts?.mono },
  actions: { flexDirection: 'row', gap: Spacing.four },
  action: { fontSize: 15, fontWeight: '600' },
});
