import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

type Tone = 'warning' | 'danger' | 'success' | 'neutral';

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const theme = useTheme();
  const color = tone === 'neutral' ? theme.textSecondary : theme[tone];
  return (
    <View style={[styles.badge, { borderColor: color }]} accessibilityLabel={label}>
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
}

/** Shown next to any server reached over plain http://. */
export function HttpWarningBadge() {
  return <Badge label="HTTP · not encrypted" tone="warning" />;
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  text: { fontSize: 12, fontWeight: '600' },
});
