import { ScrollView, StyleSheet, Text } from 'react-native';

import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function HomeScreen() {
  const theme = useTheme();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.container}
      style={{ backgroundColor: theme.background }}>
      <Text style={[styles.body, { color: theme.text }]} accessibilityRole="text">
        Manage your Nginx Proxy Manager servers.
      </Text>
      <Text style={[styles.hint, { color: theme.textSecondary }]}>
        Add a server with its LAN IP, Tailscale IP or HTTPS address and your NPM login. Server
        management arrives in Phase 2.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.three,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
  },
  body: { fontSize: 17, fontWeight: '600' },
  hint: { fontSize: 15 },
});
