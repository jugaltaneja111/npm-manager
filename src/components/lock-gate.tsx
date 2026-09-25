import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { authenticate, RELOCK_AFTER_MS } from '@/lib/biometrics';
import { useSettings } from '@/store/settings';

import { Button } from './form-controls';
import { Icon } from './icon';

/**
 * Covers the app until the user unlocks, when the lock is on: at launch and after the app has been
 * in the background for RELOCK_AFTER_MS. While inactive (app switcher) it also hides the content.
 */
export function LockGate() {
  const theme = useTheme();
  const enabled = useSettings((s) => s.lockEnabled);
  const hydrated = useSettings((s) => s.hydrated);
  const locked = useSettings((s) => s.locked);
  const setLocked = useSettings((s) => s.setLocked);
  const [covered, setCovered] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const backgroundedAt = useRef<number | null>(null);
  const prompting = useRef(false);

  /** Shows the system prompt; state changes only happen in the promise callbacks. */
  const unlock = useCallback(() => {
    if (prompting.current) return;
    prompting.current = true;
    authenticate()
      .then((ok) => {
        setError(ok ? null : 'Not unlocked. Try again.');
        if (ok) setLocked(false);
      })
      .catch(() => setError('Unlock is unavailable on this device.'))
      .finally(() => {
        prompting.current = false;
      });
  }, [setLocked]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') backgroundedAt.current = Date.now();
      // The biometric prompt itself makes the app briefly inactive; don't cover over it.
      setCovered(state !== 'active' && !prompting.current);
      if (state === 'active') {
        const away = backgroundedAt.current ? Date.now() - backgroundedAt.current : 0;
        backgroundedAt.current = null;
        if (away >= RELOCK_AFTER_MS) setLocked(true);
      }
    });
    return () => sub.remove();
  }, [setLocked]);

  // Ask straight away whenever the lock screen appears.
  const showLock = hydrated && enabled && locked;
  useEffect(() => {
    if (showLock && AppState.currentState === 'active') unlock();
  }, [showLock, unlock]);

  if (!hydrated)
    return <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }]} />;
  if (!enabled || (!locked && !covered)) return null;

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: theme.background }]}
      accessibilityViewIsModal>
      <Icon name="lock" size={44} color={theme.tint} />
      <Text style={[styles.title, { color: theme.text }]}>NPM Manager is locked</Text>
      {locked && (
        <>
          {error && <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>}
          <View style={styles.button}>
            <Button label="Unlock" onPress={unlock} />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
    zIndex: 1000,
  },
  title: { fontSize: 20, fontWeight: '600' },
  error: { fontSize: 15 },
  button: { alignSelf: 'stretch', maxWidth: 320, width: '100%', marginHorizontal: 'auto' },
});
