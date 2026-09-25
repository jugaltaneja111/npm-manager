import { router, usePathname } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isPlainHttp } from '@/api/url';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SECTIONS } from '@/lib/sections';
import { useLayout } from '@/store/layout';
import { useActiveServer } from '@/store/servers';

import { HttpWarningBadge } from './badge';
import { Icon } from './icon';

export const SIDEBAR_WIDTH = 240;

/** Shows or hides the iPad sidebar; also placed in the header while the sidebar is hidden. */
export function SidebarToggle() {
  const theme = useTheme();
  const hidden = useLayout((s) => s.sidebarHidden);
  const toggle = useLayout((s) => s.toggleSidebar);
  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={hidden ? 'Show sidebar' : 'Hide sidebar'}
      hitSlop={10}
      style={styles.toggle}>
      <Icon name="sidebar" size={22} color={theme.tint} />
    </Pressable>
  );
}

/** iPad sidebar: sections plus the active server switcher. */
export function Sidebar() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const server = useActiveServer();

  const isActive = (match: string) =>
    match === '/' ? pathname === '/' : pathname === match || pathname.startsWith(`${match}/`);

  return (
    <View
      style={[
        styles.sidebar,
        { backgroundColor: theme.backgroundElement, borderRightColor: theme.backgroundSelected },
      ]}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + Spacing.three }}>
        <View style={styles.titleRow}>
          <Text style={[styles.appName, { color: theme.text }]} accessibilityRole="header">
            NPM Manager
          </Text>
          <SidebarToggle />
        </View>
        {SECTIONS.map((s) => {
          const active = isActive(s.match);
          return (
            <Pressable
              key={s.label}
              // Sections replace each other rather than stacking up, so there's never a
              // back button to the previous section.
              onPress={() => !active && router.replace(s.href)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={s.label}
              style={[styles.item, active && { backgroundColor: theme.tint }]}>
              <Icon name={s.icon} size={20} color={active ? '#fff' : theme.tint} />
              <Text style={[styles.itemText, { color: active ? '#fff' : theme.text }]}>
                {s.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Pressable
        onPress={() => router.push('/servers')}
        accessibilityRole="button"
        accessibilityLabel={
          server ? `Active server ${server.name}. Tap to switch.` : 'Add a server'
        }
        style={[
          styles.server,
          {
            borderTopColor: theme.backgroundSelected,
            paddingBottom: insets.bottom + Spacing.three,
          },
        ]}>
        <Icon name="servers" size={20} color={theme.tint} />
        <View style={styles.serverText}>
          <Text style={[styles.itemText, { color: theme.text }]} numberOfLines={1}>
            {server?.name ?? 'Add a server'}
          </Text>
          {server && (
            <Text style={[styles.serverUrl, { color: theme.textSecondary }]} numberOfLines={1}>
              {server.baseUrl}
            </Text>
          )}
          {server && isPlainHttp(server.baseUrl) && <HttpWarningBadge />}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: { width: SIDEBAR_WIDTH, borderRightWidth: StyleSheet.hairlineWidth },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    marginBottom: Spacing.three,
  },
  appName: { fontSize: 22, fontWeight: '700' },
  toggle: { padding: 4 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginHorizontal: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: 10,
    borderRadius: 10,
  },
  itemText: { fontSize: 17 },
  server: {
    flexDirection: 'row',
    gap: Spacing.two,
    padding: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  serverText: { flex: 1, gap: 2 },
  serverUrl: { fontSize: 13 },
});
