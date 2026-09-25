import { router, usePathname, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isPlainHttp } from '@/api/url';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useActiveServer } from '@/store/servers';

import { HttpWarningBadge } from './badge';

const SECTIONS: { href: Href; match: string; label: string; icon: SFSymbol }[] = [
  { href: '/', match: '/', label: 'Dashboard', icon: 'square.grid.2x2' },
  {
    href: '/proxy-hosts',
    match: '/proxy-hosts',
    label: 'Proxy Hosts',
    icon: 'arrow.left.arrow.right',
  },
];

export const SIDEBAR_WIDTH = 240;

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
        <Text style={[styles.appName, { color: theme.text }]} accessibilityRole="header">
          NPM Manager
        </Text>
        {SECTIONS.map((s) => {
          const active = isActive(s.match);
          return (
            <Pressable
              key={s.label}
              onPress={() => router.navigate(s.href)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={s.label}
              style={[styles.item, active && { backgroundColor: theme.tint }]}>
              <SymbolView name={s.icon} size={20} tintColor={active ? '#fff' : theme.tint} />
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
        <SymbolView name="server.rack" size={20} tintColor={theme.tint} />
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
  appName: {
    fontSize: 22,
    fontWeight: '700',
    paddingHorizontal: Spacing.three,
    marginBottom: Spacing.three,
  },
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
