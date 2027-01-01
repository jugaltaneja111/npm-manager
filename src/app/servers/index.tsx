import { router, Stack } from 'expo-router';
import { resetAfterServerSwitch } from '@/lib/navigation';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { isPlainHttp } from '@/api/url';
import { HttpWarningBadge } from '@/components/badge';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useServers } from '@/store/servers';
import { Icon } from '@/components/icon';

export default function ServersScreen() {
  const theme = useTheme();
  const servers = useServers((s) => s.servers);
  const activeId = useServers((s) => s.activeId);
  const setActive = useServers((s) => s.setActive);

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={() => router.push('/servers/new')}
              accessibilityRole="button"
              accessibilityLabel="Add server"
              hitSlop={10}>
              <Icon name="add" color={theme.tint} size={22} />
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={styles.container}>
        {servers.length === 0 ? (
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            No servers yet. Tap + to add one.
          </Text>
        ) : (
          <View style={[styles.group, { backgroundColor: theme.backgroundElement }]}>
            {servers.map((s, i) => {
              const active = s.id === activeId;
              return (
                <View
                  key={s.id}
                  style={[
                    styles.row,
                    i > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: theme.backgroundSelected,
                    },
                  ]}>
                  <Pressable
                    style={styles.rowMain}
                    onPress={() => {
                      setActive(s.id);
                      resetAfterServerSwitch();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${s.name}${active ? ', active' : ''}`}
                    accessibilityHint="Makes this the active server">
                    <View style={styles.check}>
                      {active && <Icon name="check" color={theme.tint} size={18} />}
                    </View>
                    <View style={styles.rowText}>
                      <Text style={[styles.name, { color: theme.text }]}>{s.name}</Text>
                      <Text style={[styles.url, { color: theme.textSecondary }]} numberOfLines={1}>
                        {s.baseUrl} · {s.identity}
                      </Text>
                      {isPlainHttp(s.baseUrl) && <HttpWarningBadge />}
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={() => router.push({ pathname: '/servers/[id]', params: { id: s.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${s.name}`}
                    hitSlop={10}>
                    <Icon name="info" color={theme.tint} size={22} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.three,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  empty: { fontSize: 15, textAlign: 'center', marginTop: Spacing.five },
  group: { borderRadius: 12, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.two,
    paddingRight: Spacing.three,
  },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  check: { width: 40, alignItems: 'center' },
  rowText: { flex: 1, gap: 2 },
  name: { fontSize: 17, fontWeight: '600' },
  url: { fontSize: 13 },
});
