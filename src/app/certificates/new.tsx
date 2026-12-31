import { zodResolver } from '@hookform/resolvers/zod';
import { goBackOr } from '@/lib/navigation';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import type { NpmSession } from '@/api/session';
import { Field, Section, Segmented } from '@/components/form-controls';
import { LetsEncryptFields } from '@/components/lets-encrypt-fields';
import { FormShell, TextField, useSubmitState } from '@/components/form-shell';
import { NoServer } from '@/components/no-server';
import { Spacing } from '@/constants/theme';
import { useCreateLetsEncrypt } from '@/hooks/use-certificates';
import { useActiveSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import {
  letsEncryptDefaults,
  letsEncryptFormSchema,
  letsEncryptPayload,
  type LetsEncryptFormInput,
  type LetsEncryptFormOutput,
} from '@/lib/certificate-form';

const KEY_TYPES = [
  { value: 'ecdsa' as const, label: 'ECDSA' },
  { value: 'rsa' as const, label: 'RSA' },
];

export default function NewCertificateScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return (
    <RequestForm
      serverId={active.server.id}
      session={active.session}
      email={active.server.identity}
    />
  );
}

function RequestForm({
  serverId,
  session,
  email,
}: {
  serverId: string;
  session: NpmSession;
  email: string;
}) {
  const theme = useTheme();
  const create = useCreateLetsEncrypt(serverId, session);
  const submitState = useSubmitState();
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty, isSubmitSuccessful },
  } = useForm<LetsEncryptFormInput, unknown, LetsEncryptFormOutput>({
    resolver: zodResolver(letsEncryptFormSchema),
    defaultValues: letsEncryptDefaults(),
  });
  const challenge = useWatch({ control, name: 'challenge' });

  const submit = handleSubmit(async (v) => {
    if (await submitState.run(() => create.mutateAsync(letsEncryptPayload(v))))
      goBackOr('/certificates');
  });

  return (
    <FormShell
      submitLabel="Request certificate"
      onSubmit={submit}
      submitting={isSubmitting}
      dirty={isDirty && !isSubmitSuccessful}
      error={submitState.error}>
      <Section
        title="Domains"
        footer="One per line. Wildcards (*.example.com) need the DNS challenge.">
        <TextField
          control={control}
          name="domains"
          label="Domain names"
          error={errors.domains?.message}
          stacked
          multiline
          keyboardType="url"
          placeholder={'example.com\nwww.example.com'}
        />
      </Section>
      <Section
        title="Challenge"
        footer={
          challenge === 'http'
            ? 'Let’s Encrypt connects to these domains on port 80, so they must already point at this NPM server from the internet.'
            : 'NPM creates a DNS record through your provider’s API. Works for wildcards and servers not reachable from the internet.'
        }>
        <LetsEncryptFields
          control={control}
          serverId={serverId}
          session={session}
          names={{
            challenge: 'challenge',
            provider: 'dns_provider',
            credentials: 'dns_provider_credentials',
            propagation: 'propagation_seconds',
          }}
        />
      </Section>
      <Section title="Key">
        <Field label="Key type">
          <Controller
            control={control}
            name="key_type"
            render={({ field }) => (
              <Segmented
                options={KEY_TYPES}
                value={field.value}
                onChange={field.onChange}
                accessibilityLabel="Key type"
              />
            )}
          />
        </Field>
      </Section>
      <Text style={[styles.note, { color: theme.textSecondary }]}>
        Let’s Encrypt registers the certificate to your NPM account email ({email}) and you agree to
        its terms of service.
      </Text>
      {isSubmitting && (
        <View style={styles.progress} accessibilityLiveRegion="polite">
          <ActivityIndicator />
          <Text style={{ color: theme.textSecondary }}>
            Requesting… certbot runs on the server and can take a few minutes. Keep the app open.
          </Text>
        </View>
      )}
    </FormShell>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 13, marginHorizontal: Spacing.three },
  error: { fontSize: 13, marginHorizontal: Spacing.three },
  progress: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'center',
    padding: Spacing.three,
  },
});
