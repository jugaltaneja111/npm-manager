import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Button } from './form-controls';

export function NoServer() {
  const theme = useTheme();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}>
      <Text style={[styles.text, { color: theme.textSecondary }]}>Add a server first.</Text>
      <Button label="Add server" onPress={() => router.push('/servers/new')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: Spacing.three, gap: Spacing.three },
  text: { fontSize: 15 },
});
