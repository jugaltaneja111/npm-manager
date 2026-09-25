import { Pressable, StyleSheet, Text, View } from 'react-native';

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

const styles = StyleSheet.create({
  box: { borderRadius: 12, padding: Spacing.three, gap: Spacing.two },
  title: { fontSize: 15, fontWeight: '600' },
  detail: { fontSize: 13, fontFamily: Fonts?.mono },
  actions: { flexDirection: 'row', gap: Spacing.four },
  action: { fontSize: 15, fontWeight: '600' },
});
