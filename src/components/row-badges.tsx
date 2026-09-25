import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

import { Badge } from './badge';
import { Icon } from './icon';

/** Small inline badges shared by host rows. */
export function SslBadge() {
  const theme = useTheme();
  return (
    <View style={styles.inline}>
      <Icon name="lock" size={12} color={theme.success} />
      <Text style={[styles.small, { color: theme.success }]}>SSL</Text>
    </View>
  );
}

export function TextBadge({ text }: { text: string }) {
  const theme = useTheme();
  return <Text style={[styles.small, { color: theme.textSecondary }]}>{text}</Text>;
}

export const OfflineBadge = () => <Badge label="Offline" tone="danger" />;

const styles = StyleSheet.create({
  inline: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  small: { fontSize: 12, fontWeight: '600' },
});
