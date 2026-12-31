import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  ActivityIndicator,
  Alert,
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
import { isPlainHttp, isPublicPlainHttp, normalizeBaseUrl } from '@/api/url';
import { HttpWarningBadge } from '@/components/badge';
import { Button, Field, Section } from '@/components/form-controls';
import { FormScrollView, useSubmitAttempt } from '@/components/form-scroll';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useTwoFactorPrompt } from '@/hooks/use-two-factor';
import { useUnsavedChangesWarning } from '@/hooks/use-unsaved-changes';
import { queryClient } from '@/lib/query-client';
import {
  deleteServerSecrets,
  passwordKey,
  secretStorageLabel,
  secureStore,
  tokenKey,
} from '@/storage/secrets';
import { newServerId, useServers, type Server } from '@/store/servers';

const makeSchema = (passwordRequired: boolean) =>
  z.object({
    name: z.string().trim().max(60, 'Keep the name under 60 characters'),
    address: z
      .string()
      .trim()
      .min(1, 'Enter the server address')
      .refine((v) => normalizeBaseUrl(v) !== null, 'That is not a valid address'),
    identity: z.string().trim().pipe(z.email('Enter the email you use to log in to NPM')),
    password: passwordRequired ? z.string().min(1, 'Enter your NPM password') : z.string(),
  });

function confirmPublicHttp(baseUrl: string): Promise<boolean> {
  if (!isPublicPlainHttp(baseUrl)) return Promise.resolve(true);
  return new Promise((resolve) => {
    Alert.alert(
      'Connect over HTTP?',
      `${baseUrl} is a public address and does not use HTTPS. The password and token would travel unencrypted. Continue anyway?`,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Continue', style: 'destructive', onPress: () => resolve(true) },
      ],
    );
  });
}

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
  const { attempt, attempted } = useSubmitAttempt();
  const [status, setStatus] = useState<TestStatus>({ state: 'idle' });
  // Token from "Test connection", reused on save (so a 2FA user isn't asked twice) only if the
  // address, email and typed password are unchanged. Held in memory only.
  const [tested, setTested] = useState<{ key: string; token: TokenResponse } | null>(null);

  const {
    control,
    handleSubmit,
    trigger,
    getValues,
    formState: { errors, isSubmitting, isDirty, isSubmitSuccessful },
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
  const addressChanged = !!server && !!preview && preview !== server.baseUrl;
  useUnsavedChangesWarning(isDirty && !isSubmitting && !isSubmitSuccessful);

  const tokenKeyFor = (v: FormValues) =>
    `${normalizeBaseUrl(v.address)}|${v.identity.trim().toLowerCase()}|${v.password}`;

  /**
   * Checks the address and signs in with the form's email and password (the saved password when
   * editing and the field is empty). Returns the token, or null after showing why it failed.
   */
  const signIn = async (v: FormValues): Promise<TokenResponse | null> => {
    const baseUrl = normalizeBaseUrl(v.address)!;
    const identity = v.identity.trim().toLowerCase();
    const reuseSaved = !!server && server.baseUrl === baseUrl;
    const password =
      v.password || (reuseSaved ? await secureStore.get(passwordKey(server.id)) : null);
    if (!password) {
      setStatus({
        state: 'error',
        message: addressChanged
          ? 'Enter the password again because the server address changed.'
          : 'Enter your NPM password.',
      });
      return null;
    }
    if (!(await confirmPublicHttp(baseUrl))) {
      setStatus({ state: 'idle' });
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
    if (!(await trigger(['address', 'identity', 'password'], { shouldFocus: true }))) return;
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
      if (server && server.baseUrl !== baseUrl && !v.password) {
        setStatus({
          state: 'error',
          message: 'Enter the password again because the server address changed.',
        });
        return;
      }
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
    placeholderTextColor: theme.placeholder,
    accessibilityLabel: labels[name],
    style: inputStyle,
  });

  return (
    <FormScrollView
      attempt={attempt}
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}>
      <Section title="Server">
        <Field label={labels.name} error={errors.name?.message}>
          <Controller
            control={control}
            name="name"
            render={({ field }) => (
              <TextInput
                ref={field.ref}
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
                ref={field.ref}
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
                ref={field.ref}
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
                ref={field.ref}
                {...fieldProps('password')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                placeholder={isNew || addressChanged ? 'Required' : 'Saved · leave empty to keep'}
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
        Use the email you sign in to Nginx Proxy Manager with. The password is kept in the{' '}
        {secretStorageLabel()} on this device only.
      </Text>

      <View style={styles.buttons}>
        <Button
          label={status.state === 'testing' && !isSubmitting ? 'Testing…' : 'Test connection'}
          onPress={attempted(testConnection)}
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
          onPress={attempted(save)}
          disabled={isSubmitting}
        />
        {!isNew && <Button label="Remove server" onPress={confirmDelete} variant="destructive" />}
      </View>
    </FormScrollView>
  );
}

const labels: Record<keyof FormValues, string> = {
  name: 'Name',
  address: 'Address',
  identity: 'Email',
  password: 'Password',
};

const styles = StyleSheet.create({
  container: {
    padding: Spacing.three,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  input: { fontSize: 17, paddingVertical: Spacing.one },
  hint: { paddingHorizontal: Spacing.three, gap: Spacing.one },
  hintText: { fontSize: 13 },
  buttons: { gap: Spacing.three, marginTop: Spacing.four },
  status: { fontSize: 15, textAlign: 'center' },
});
