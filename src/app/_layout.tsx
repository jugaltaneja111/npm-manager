import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';
import { Appearance, Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { LockGate } from '@/components/lock-gate';
import { Sidebar, SidebarToggle } from '@/components/sidebar';
import { TextPromptHost } from '@/components/text-prompt';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useIsWide } from '@/hooks/use-is-wide';
import { bindQueryFocusToAppState, queryClient } from '@/lib/query-client';
import { useLayout } from '@/store/layout';
import { useSettings } from '@/store/settings';

/** Sections with list / detail / new / edit routes: [route base, plural title, singular title]. */
const RESOURCES: [string, string, string][] = [
  ['proxy-hosts', 'Proxy Hosts', 'Proxy Host'],
  ['redirection-hosts', 'Redirection Hosts', 'Redirection Host'],
  ['streams', 'Streams', 'Stream'],
  ['dead-hosts', '404 Hosts', '404 Host'],
  ['access-lists', 'Access Lists', 'Access List'],
];

/**
 * Compact, solid header: content starts below it. From iOS 26 headers are see-through by default, and
 * FormScrollView needs offset 0 to be the top of the visible area.
 */
const compact = { headerLargeTitleEnabled: false, headerTransparent: false } as const;
const modal = { presentation: 'modal', ...compact } as const;

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const appearance = useSettings((s) => s.appearance);
  // Native parts (alerts, action sheets, keyboard, status bar) follow the chosen theme too.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Appearance.setColorScheme(appearance === 'system' ? 'unspecified' : appearance);
  }, [appearance]);
  useEffect(() => bindQueryFocusToAppState(), []);
  const wide = useIsWide();
  const sidebarHidden = useLayout((s) => s.sidebarHidden);
  const showSidebar = wide && !sidebarHidden;
  /** Top-level section screens: on iPad the sidebar is the navigation, so no back button. */
  const section = (title: string) => ({
    title,
    ...(wide && {
      headerBackVisible: false,
      headerLeft: sidebarHidden ? () => <SidebarToggle /> : undefined,
    }),
  });

  return (
    <GestureHandlerRootView style={styles.fill}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <View style={styles.row}>
            {showSidebar && <Sidebar />}
            <View style={styles.fill}>
              {/* On iPad the sidebar already names the section, so titles stay compact. */}
              <Stack screenOptions={{ headerLargeTitleEnabled: !wide }}>
                <Stack.Screen name="index" options={section('Dashboard')} />
                {RESOURCES.flatMap(([base, plural, singular]) => [
                  <Stack.Screen key={base} name={`${base}/index`} options={section(plural)} />,
                  <Stack.Screen
                    key={`${base}-id`}
                    name={`${base}/[id]`}
                    options={{ title: singular, ...compact }}
                  />,
                  <Stack.Screen
                    key={`${base}-new`}
                    name={`${base}/new`}
                    options={{ title: `Add ${singular}`, ...modal }}
                  />,
                  <Stack.Screen
                    key={`${base}-edit`}
                    name={`${base}/edit/[id]`}
                    options={{ title: `Edit ${singular}`, ...modal }}
                  />,
                ])}
                <Stack.Screen name="certificates/index" options={section('Certificates')} />
                <Stack.Screen
                  name="certificates/[id]"
                  options={{ title: 'Certificate', ...compact }}
                />
                <Stack.Screen
                  name="certificates/new"
                  options={{ title: "Let's Encrypt Certificate", ...modal }}
                />
                <Stack.Screen name="audit-log/index" options={section('Audit Log')} />
                <Stack.Screen name="logs/index" options={section('Logs')} />
                <Stack.Screen
                  name="logs/[hostType]/[hostId]"
                  options={{ title: 'Logs', ...compact }}
                />
                <Stack.Screen name="settings/index" options={section('Settings')} />
                <Stack.Screen
                  name="servers/index"
                  options={{ title: 'Servers', presentation: 'modal' }}
                />
                <Stack.Screen name="servers/new" options={{ title: 'Add Server', ...modal }} />
                <Stack.Screen name="servers/[id]" options={{ title: 'Edit Server', ...modal }} />
              </Stack>
            </View>
          </View>
          <TextPromptHost />
          <LockGate />
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flex: 1, flexDirection: 'row' },
});
