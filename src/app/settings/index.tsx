import { useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { getHealth, versionString } from '@/api/auth';
import { describeError } from '@/api/errors';
import { Row, Value } from '@/components/detail-parts';
import { Field, Section, Segmented, ToggleRow } from '@/components/form-controls';
import { Icon } from '@/components/icon';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { authenticate, getLockMethod, type LockMethod } from '@/lib/biometrics';
import { useActiveServer, useServers } from '@/store/servers';
import { useSettings, type Appearance } from '@/store/settings';

const APPEARANCES: { value: Appearance; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const inExpoGo = Constants.executionEnvironment === 'storeClient';

export default function SettingsScreen() {
  const theme = useTheme();
  const appearance = useSettings((s) => s.appearance);
  const setAppearance = useSettings((s) => s.setAppearance);
  const lockEnabled = useSettings((s) => s.lockEnabled);
  const setLockEnabled = useSettings((s) => s.setLockEnabled);
  const serverCount = useServers((s) => s.servers.length);
  const server = useActiveServer();
  const [method, setMethod] = useState<LockMethod | null>(null);

  useEffect(() => {
    getLockMethod()
      .then(setMethod)
      .catch(() =>
        setMethod({ available: false, label: 'Device lock', reason: 'Not supported here.' }),
      );
  }, []);

  const health = useQuery({
    queryKey: ['server', server?.id ?? 'none', 'health'],
    queryFn: () => getHealth(server!.baseUrl),
    enabled: !!server,
  });

  const toggleLock = async (on: boolean) => {
    if (!on) return setLockEnabled(false);
    if (!method?.available) {
      Alert.alert('Can’t turn on the lock', method?.reason ?? 'No device lock is set up.');
      return;
    }
    try {
      // Confirm the user can actually unlock before locking them out.
      if (await authenticate('Confirm to turn on the app lock')) setLockEnabled(true);
    } catch (err) {
      Alert.alert('Can’t turn on the lock', describeError(err));
    }
  };

  const label = method ? `Require ${method.label}` : 'Require device unlock';
  const footer = [
    'Asks when the app opens and after a minute in the background. Content is hidden in the app switcher.',
    inExpoGo && Platform.OS === 'ios'
      ? 'In Expo Go, iPhone uses your passcode here: Face ID only works in the installed app build.'
      : null,
    method && !method.available ? method.reason : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}>
      <Section title="Appearance">
        <Field label="Theme">
          <Segmented
            options={APPEARANCES}
            value={appearance}
            onChange={setAppearance}
            accessibilityLabel="Theme"
          />
        </Field>
      </Section>

      <Section title="Security" footer={footer}>
        <ToggleRow
          label={label}
          value={lockEnabled}
          onChange={(on) => void toggleLock(on)}
          disabled={method !== null && !method.available && !lockEnabled}
        />
      </Section>

      <Section title="Servers">
        <Pressable
          onPress={() => router.push('/servers')}
          accessibilityRole="button"
          accessibilityLabel={`Manage servers, ${serverCount} saved`}
          style={[styles.link, { borderBottomColor: theme.backgroundSelected }]}>
          <Text style={[styles.linkText, { color: theme.text }]}>Manage servers</Text>
          <Text style={{ color: theme.textSecondary }}>{serverCount}</Text>
          <Icon name="chevron" size={14} color={theme.textSecondary} />
        </Pressable>
      </Section>

      <Section title="About">
        <Row label="App version">
          <Value>{Constants.expoConfig?.version ?? '—'}</Value>
        </Row>
        {server && (
          <Row label={`NPM on ${server.name}`}>
            <Value>
              {health.data ? versionString(health.data) : health.error ? 'unreachable' : '…'}
            </Value>
          </Row>
        )}
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.three,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  linkText: { flex: 1, fontSize: 17 },
});
