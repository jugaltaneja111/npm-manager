import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Sidebar } from '@/components/sidebar';
import { TextPromptHost } from '@/components/text-prompt';
import { useIsWide } from '@/hooks/use-is-wide';
import { queryClient } from '@/lib/query-client';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const wide = useIsWide();

  return (
    <GestureHandlerRootView style={styles.fill}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <View style={styles.row}>
            {wide && <Sidebar />}
            <View style={styles.fill}>
              {/* On iPad the sidebar already names the section, so titles stay compact. */}
              <Stack screenOptions={{ headerLargeTitle: !wide }}>
                <Stack.Screen name="index" options={{ title: 'Dashboard' }} />
                <Stack.Screen name="proxy-hosts/index" options={{ title: 'Proxy Hosts' }} />
                <Stack.Screen
                  name="proxy-hosts/[id]"
                  options={{ title: 'Proxy Host', headerLargeTitle: false }}
                />
                <Stack.Screen
                  name="proxy-hosts/new"
                  options={{
                    title: 'New Proxy Host',
                    presentation: 'modal',
                    headerLargeTitle: false,
                  }}
                />
                <Stack.Screen
                  name="proxy-hosts/edit/[id]"
                  options={{
                    title: 'Edit Proxy Host',
                    presentation: 'modal',
                    headerLargeTitle: false,
                  }}
                />
                <Stack.Screen
                  name="servers/index"
                  options={{ title: 'Servers', presentation: 'modal' }}
                />
                <Stack.Screen
                  name="servers/new"
                  options={{ title: 'Add Server', presentation: 'modal', headerLargeTitle: false }}
                />
                <Stack.Screen
                  name="servers/[id]"
                  options={{ title: 'Edit Server', presentation: 'modal', headerLargeTitle: false }}
                />
              </Stack>
            </View>
          </View>
          <TextPromptHost />
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flex: 1, flexDirection: 'row' },
});
