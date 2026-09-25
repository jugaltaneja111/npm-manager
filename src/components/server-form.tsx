import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { z } from 'zod';

import { getHealth, login, versionString } from '@/api/auth';
import { describeError, TwoFactorRequiredError } from '@/api/errors';
import type { TokenResponse } from '@/api/schemas';
import { forgetSession } from '@/api/session';
import { isPlainHttp, normalizeBaseUrl } from '@/api/url';
import { HttpWarningBadge } from '@/components/badge';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useTwoFactorPrompt } from '@/hooks/use-two-factor';
import { queryClient } from '@/lib/query-client';
import { deleteServerSecrets, passwordKey, secureStore, tokenKey } from '@/storage/secrets';
import { newServerId, useServers, type Server } from '@/store/servers';

const makeSchema = (isNew: boolean) =>
  z.object({
    name: z.string().trim().max(60, 'Keep the name under 60 characters'),
    address: z
      .string()
      .trim()
      .min(1, 'Enter the server address')
      .refine((v) => normalizeBaseUrl(v) !== null, 'That is not a valid address'),
    identity: z.string().trim().pipe(z.email('Enter the email you use to log in to NPM')),
    password: isNew ? z.string().min(1, 'Enter your NPM password') : z.string(),
  });

type FormValues = z.input<ReturnType<typeof makeSchema>>;

type TestStatus =
  | { state: 'idle' }
  | { state: 'testing' }
  | { state: 'ok'; message: string }
  | { state: 'error'; message: string };

export function ServerForm({
  server,
  onDone,
}: {
  server?: Server;
  /** Called after save or delete. */
  onDone: () => void;
}) {
  const theme = useTheme();
  const isNew = !server;
  const upsert = useServers((s) => s.upsert);
  const remove = useServers((s) => s.remove);
  const promptTwoFactor = useTwoFactorPrompt();
  const [status, setStatus] = useState<TestStatus>({ state: 'idle' });
  // Token from "Test connection", reused on save (so a 2FA user isn't asked twice) only if the
  // address, email and typed password are unchanged. Held in memory only.
  const [tested, setTested] = useState<{ key: string; token: TokenResponse } | null>(null);

  const {
    control,
    handleSubmit,
    trigger,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(makeSchema(isNew)),
    defaultValues: {
      name: server?.name ?? '',
      address: server?.baseUrl ?? '',
      identity: server?.identity ?? '',
      password: '',
    },
  });

  const preview = normalizeBaseUrl(useWatch({ control, name: 'address' }) ?? '');

  const tokenKeyFor = (v: FormValues) =>
    `${normalizeBaseUrl(v.address)}|${v.identity.trim().toLowerCase()}|${v.password}`;

  /**
   * Checks the address and signs in with the form's email and password (the saved password when
   * editing and the field is empty). Returns the token, or null after showing why it failed.
   */
  const signIn = async (v: FormValues): Promise<TokenResponse | null> => {
    const baseUrl = normalizeBaseUrl(v.address)!;
    const identity = v.identity.trim().toLowerCase();
    const password = v.password || (server ? await secureStore.get(passwordKey(server.id)) : null);
    if (!password) {
      setStatus({ state: 'error', message: 'Enter your NPM password.' });
      return null;
    }

    setStatus({ state: 'testing' });
    try {
      const health = await getHealth(baseUrl);
      if (!health.setup) {
        setStatus({
          state: 'error',
          message: `NPM ${versionString(health)} is reachable but not set up yet. Create the first user in its web UI.`,
        });
        return null;
      }
      let token: TokenResponse | null;
      try {
        token = await login(baseUrl, identity, password);
      } catch (err) {
        if (!(err instanceof TwoFactorRequiredError)) throw err;
        token = await promptTwoFactor(baseUrl, err.challengeToken);
        if (!token) {
          setStatus({ state: 'error', message: 'Two-factor check cancelled.' });
          return null;
        }
      }
      setTested({ key: tokenKeyFor(v), token });
      setStatus({ state: 'ok', message: `Connected · NPM ${versionString(health)} · logged in` });
      return token;
    } catch (err) {
      setStatus({ state: 'error', message: describeError(err) });
      return null;
    }
  };

  const testConnection = async () => {
    if (!(await trigger(['address', 'identity', 'password']))) return;
    await signIn(getValues());
  };

  const save = handleSubmit(async (v) => {
    const baseUrl = normalizeBaseUrl(v.address)!;
    const identity = v.identity.trim().toLowerCase();
    const id = server?.id ?? newServerId();
    const next: Server = { id, name: v.name.trim() || new URL(baseUrl).host, baseUrl, identity };

    const authChanged =
      isNew || server.baseUrl !== baseUrl || server.identity !== identity || !!v.password;
    let token: TokenResponse | null = null;
    if (authChanged) {
      // Never save a login NPM hasn't accepted: sign in first (or reuse the matching test result).
      token = tested?.key === tokenKeyFor(v) ? tested.token : await signIn(v);
      if (!token) return;
      if (v.password) await secureStore.set(passwordKey(id), v.password);
      forgetSession(id);
      await secureStore.set(tokenKey(id), JSON.stringify(token));
    }
    upsert(next);
    queryClient.removeQueries({ queryKey: ['server', id] });
    onDone();
  });

  const confirmDelete = () => {
    if (!server) return;
    Alert.alert(`Remove "${server.name}"?`, 'Its saved password is deleted from this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await deleteServerSecrets(secureStore, server.id);
          forgetSession(server.id);
          remove(server.id);
          queryClient.removeQueries({ queryKey: ['server', server.id] });
          onDone();
        },
      },
    ]);
  };

  const inputStyle = [styles.input, { color: theme.text }];
  const fieldProps = (name: keyof FormValues): Partial<TextInputProps> => ({
    placeholderTextColor: theme.textSecondary,
    accessibilityLabel: labels[name],
    style: inputStyle,
  });

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}>
      <Section title="Server">
        <Field label={labels.name} error={errors.name?.message}>
          <Controller
            control={control}
            name="name"
            render={({ field }) => (
              <TextInput
                {...fieldProps('name')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                placeholder="Home NPM"
                returnKeyType="next"
              />
            )}
          />
        </Field>
        <Field label={labels.address} error={errors.address?.message}>
          <Controller
            control={control}
            name="address"
            render={({ field }) => (
              <TextInput
                {...fieldProps('address')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                placeholder="192.168.0.19:81 or https://npm.example.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                textContentType="URL"
              />
            )}
          />
        </Field>
      </Section>
      <View style={styles.hint}>
        <Text style={[styles.hintText, { color: theme.textSecondary }]}>
          {preview
            ? `Connects to ${preview}`
            : 'LAN IP, Tailscale IP or HTTPS address of the NPM admin page. A bare IP uses port 81.'}
        </Text>
        {preview && isPlainHttp(preview) && <HttpWarningBadge />}
      </View>

      <Section title="NPM login">
        <Field label={labels.identity} error={errors.identity?.message}>
          <Controller
            control={control}
            name="identity"
            render={({ field }) => (
              <TextInput
                {...fieldProps('identity')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                placeholder="you@example.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="username"
                autoComplete="email"
              />
            )}
          />
        </Field>
        <Field label={labels.password} error={errors.password?.message}>
          <Controller
            control={control}
            name="password"
            render={({ field }) => (
              <TextInput
                {...fieldProps('password')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                placeholder={isNew ? 'Required' : 'Saved · leave empty to keep'}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
              />
            )}
          />
        </Field>
      </Section>
      <Text style={[styles.hintText, styles.hint, { color: theme.textSecondary }]}>
        Use the email you sign in to Nginx Proxy Manager with. The password is kept in the iOS
        Keychain on this device only.
      </Text>

      <View style={styles.buttons}>
        <Button
          label={status.state === 'testing' && !isSubmitting ? 'Testing…' : 'Test connection'}
          onPress={testConnection}
          disabled={status.state === 'testing' || isSubmitting}
          variant="secondary"
        />
        {status.state === 'testing' && <ActivityIndicator />}
        {(status.state === 'ok' || status.state === 'error') && (
          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.status,
              { color: status.state === 'ok' ? theme.success : theme.danger },
            ]}>
            {status.state === 'ok' ? '✓ ' : ''}
            {status.message}
          </Text>
        )}
        <Button
          label={isSubmitting ? 'Signing in…' : isNew ? 'Add server' : 'Save changes'}
          onPress={save}
          disabled={isSubmitting}
        />
        {!isNew && <Button label="Remove server" onPress={confirmDelete} variant="destructive" />}
      </View>
    </ScrollView>
  );
}

const labels: Record<keyof FormValues, string> = {
  name: 'Name',
  address: 'Address',
  identity: 'Email',
  password: 'Password',
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
        {title.toUpperCase()}
      </Text>
      <View style={[styles.group, { backgroundColor: theme.backgroundElement }]}>{children}</View>
    </View>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.field, { borderBottomColor: theme.backgroundSelected }]}>
      <View style={styles.fieldRow}>
        <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
        <View style={styles.inputWrap}>{children}</View>
      </View>
      {error && <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>}
    </View>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'destructive';
}) {
  const theme = useTheme();
  const bg = variant === 'primary' ? theme.tint : theme.backgroundElement;
  const fg = variant === 'primary' ? '#fff' : variant === 'destructive' ? theme.danger : theme.tint;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
      ]}>
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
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
  section: { gap: Spacing.one, marginTop: Spacing.two },
  sectionTitle: { fontSize: 13, marginLeft: Spacing.three },
  group: { borderRadius: 12, overflow: 'hidden' },
  field: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  label: { fontSize: 17, minWidth: 80 },
  inputWrap: { flex: 1 },
  input: { fontSize: 17, paddingVertical: Spacing.one },
  error: { fontSize: 13, marginTop: Spacing.one },
  hint: { paddingHorizontal: Spacing.three, gap: Spacing.one },
  hintText: { fontSize: 13 },
  buttons: { gap: Spacing.three, marginTop: Spacing.four },
  button: { borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  buttonText: { fontSize: 17, fontWeight: '600' },
  status: { fontSize: 15, textAlign: 'center' },
});
