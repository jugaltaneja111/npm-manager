import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { create } from 'zustand';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type PromptRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  resolve: (value: string | null) => void;
};

const usePromptStore = create<{ request: PromptRequest | null }>(() => ({ request: null }));

/**
 * Cross-platform replacement for iOS-only `Alert.prompt`. Resolves with the text, or null if
 * cancelled. Needs <TextPromptHost /> mounted once (root layout).
 */
export function promptForText(
  title: string,
  message: string,
  confirmLabel = 'OK',
): Promise<string | null> {
  return new Promise((resolve) => {
    usePromptStore.setState({ request: { title, message, confirmLabel, resolve } });
  });
}

export function TextPromptHost() {
  const request = usePromptStore((s) => s.request);
  if (!request) return null;
  return <PromptDialog key={request.message} request={request} />;
}

function PromptDialog({ request }: { request: PromptRequest }) {
  const theme = useTheme();
  const [value, setValue] = useState('');
  const finish = (result: string | null) => {
    usePromptStore.setState({ request: null });
    request.resolve(result);
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={() => finish(null)}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          <Text style={[styles.title, { color: theme.text }]}>{request.title}</Text>
          <Text style={[styles.message, { color: theme.textSecondary }]}>{request.message}</Text>
          <TextInput
            value={value}
            onChangeText={setValue}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="ascii-capable"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            accessibilityLabel={request.title}
            onSubmitEditing={() => finish(value)}
            style={[styles.input, { color: theme.text, borderColor: theme.backgroundSelected }]}
          />
          <View style={styles.buttons}>
            <Pressable onPress={() => finish(null)} accessibilityRole="button" hitSlop={8}>
              <Text style={[styles.button, { color: theme.tint }]}>Cancel</Text>
            </Pressable>
            <Pressable onPress={() => finish(value)} accessibilityRole="button" hitSlop={8}>
              <Text style={[styles.button, styles.confirm, { color: theme.tint }]}>
                {request.confirmLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  card: { borderRadius: 14, padding: Spacing.four, gap: Spacing.two },
  title: { fontSize: 18, fontWeight: '600' },
  message: { fontSize: 15 },
  input: { borderWidth: 1, borderRadius: 8, padding: Spacing.two, fontSize: 20, letterSpacing: 4 },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.five,
    marginTop: Spacing.two,
  },
  button: { fontSize: 17 },
  confirm: { fontWeight: '600' },
});
