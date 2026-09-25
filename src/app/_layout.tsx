import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useColorScheme } from 'react-native';

import { queryClient } from '@/lib/query-client';

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Stack screenOptions={{ headerLargeTitle: true }}>
          <Stack.Screen name="index" options={{ title: 'Dashboard' }} />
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
      </ThemeProvider>
    </QueryClientProvider>
  );
}
