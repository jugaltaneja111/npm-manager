import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useFieldArray, useForm, useWatch, type Control } from 'react-hook-form';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';

import type { ProxyHost } from '@/api/schemas';
import type { NpmSession } from '@/api/session';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import {
  useAccessListOptions,
  useCertificateOptions,
  useSaveProxyHost,
} from '@/hooks/use-proxy-hosts';
import { useTheme } from '@/hooks/use-theme';
import { daysUntil, parseNpmDate } from '@/lib/dates';
import {
  emptyLocation,
  formDefaults,
  proxyHostFormSchema,
  toPayload,
  type ProxyHostFormInput,
  type ProxyHostFormOutput,
} from '@/lib/proxy-host-form';

import { ErrorView } from './error-view';
import {
  Button,
  Field,
  formStyles,
  PickerRow,
  Section,
  Segmented,
  ToggleRow,
} from './form-controls';

const SCHEMES = [
  { value: 'http' as const, label: 'http' },
  { value: 'https' as const, label: 'https' },
];

export function ProxyHostForm({
  serverId,
  session,
  host,
  onDone,
}: {
  serverId: string;
  session: NpmSession;
  host?: ProxyHost;
  onDone: (saved: ProxyHost) => void;
}) {
  const theme = useTheme();
  const save = useSaveProxyHost(serverId, session);
  const certs = useCertificateOptions(serverId, session);
  const accessLists = useAccessListOptions(serverId, session);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProxyHostFormInput, unknown, ProxyHostFormOutput>({
    resolver: zodResolver(proxyHostFormSchema),
    defaultValues: formDefaults(host),
  });
  const locations = useFieldArray({ control, name: 'locations' });
  const certificateId = useWatch({ control, name: 'certificate_id' });
  const hstsEnabled = useWatch({ control, name: 'hsts_enabled' });
  const hasCert = certificateId > 0;

  const certOptions = [
    { value: 0, label: 'None' },
    ...(certs.data ?? []).map((c) => {
      const ms = parseNpmDate(c.expires_on);
      const days = ms !== null ? daysUntil(ms) : null;
      const suffix = days === null ? '' : days < 0 ? ' (expired)' : ` (${days}d left)`;
      return { value: c.id, label: `${c.nice_name || c.domain_names.join(', ')}${suffix}` };
    }),
  ];
  // Keep the current selection visible even if the list hasn't loaded yet.
  if (hasCert && !certOptions.some((o) => o.value === certificateId)) {
    certOptions.push({
      value: certificateId,
      label: host?.certificate?.nice_name ?? `#${certificateId}`,
    });
  }
  const accessOptions = [
    { value: 0, label: 'Publicly accessible' },
    ...(accessLists.data ?? []).map((a) => ({ value: a.id, label: a.name })),
  ];

  const input = (extra?: Partial<TextInputProps>): Partial<TextInputProps> => ({
    placeholderTextColor: theme.textSecondary,
    autoCapitalize: 'none',
    autoCorrect: false,
    style: [formStyles.input, { color: theme.text }],
    ...extra,
  });

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({ id: host?.id, body: toPayload(values) });
      onDone(saved);
    } catch {
      // Shown below the form via `save.error`; the form stays open for another try.
    }
  });

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}>
      <Section title="Details">
        <Field label="Domain names" error={errors.domains?.message} stacked>
          <Controller
            control={control}
            name="domains"
            render={({ field }) => (
              <TextInput
                {...input({
                  multiline: true,
                  keyboardType: 'url',
                  accessibilityLabel: 'Domain names',
                  placeholder: 'app.example.com\nwww.example.com',
                })}
                style={[formStyles.input, formStyles.multiline, { color: theme.text }]}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </Field>
        <Field label="Scheme">
          <Controller
            control={control}
            name="forward_scheme"
            render={({ field }) => (
              <Segmented
                options={SCHEMES}
                value={field.value}
                onChange={field.onChange}
                accessibilityLabel="Forward scheme"
              />
            )}
          />
        </Field>
        <Field label="Forward host" error={errors.forward_host?.message}>
          <Controller
            control={control}
            name="forward_host"
            render={({ field }) => (
              <TextInput
                {...input({
                  keyboardType: 'url',
                  accessibilityLabel: 'Forward host',
                  placeholder: '192.168.0.50 or container-name',
                })}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </Field>
        <Field label="Forward port" error={errors.forward_port?.message}>
          <Controller
            control={control}
            name="forward_port"
            render={({ field }) => (
              <TextInput
                {...input({
                  keyboardType: 'number-pad',
                  accessibilityLabel: 'Forward port',
                  placeholder: '8080',
                })}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </Field>
        <BoolRow control={control} name="caching_enabled" label="Cache assets" />
        <BoolRow control={control} name="block_exploits" label="Block common exploits" />
        <BoolRow control={control} name="allow_websocket_upgrade" label="Websockets support" />
        <Controller
          control={control}
          name="access_list_id"
          render={({ field }) => (
            <PickerRow
              label="Access list"
              value={field.value}
              options={accessOptions}
              onChange={field.onChange}
            />
          )}
        />
      </Section>
      <Text style={[styles.note, { color: theme.textSecondary }]}>
        One domain per line. Wildcards such as *.example.com are allowed.
      </Text>

      <Section
        title="SSL"
        footer={
          hasCert
            ? undefined
            : 'Choose a certificate to enable the SSL options. Requesting new Let’s Encrypt certificates comes with the Certificates screen.'
        }>
        <Controller
          control={control}
          name="certificate_id"
          render={({ field }) => (
            <PickerRow
              label="Certificate"
              value={field.value}
              options={certOptions}
              onChange={field.onChange}
            />
          )}
        />
        <BoolRow control={control} name="ssl_forced" label="Force SSL" disabled={!hasCert} />
        <BoolRow
          control={control}
          name="http2_support"
          label="HTTP/2 support"
          disabled={!hasCert}
        />
        <BoolRow control={control} name="hsts_enabled" label="HSTS enabled" disabled={!hasCert} />
        <BoolRow
          control={control}
          name="hsts_subdomains"
          label="HSTS subdomains"
          disabled={!hasCert || !hstsEnabled}
        />
        <BoolRow
          control={control}
          name="trust_forwarded_proto"
          label="Trust upstream forwarded proto"
          hint="Use when another proxy in front sets X-Forwarded-Proto"
        />
      </Section>

      <Section title={`Custom locations · ${locations.fields.length}`}>
        {locations.fields.map((f, index) => (
          <View
            key={f.id}
            style={[styles.location, { borderBottomColor: theme.backgroundSelected }]}>
            <View style={styles.locationHeader}>
              <Text style={[styles.locationTitle, { color: theme.textSecondary }]}>
                LOCATION {index + 1}
              </Text>
              <Pressable
                onPress={() => locations.remove(index)}
                accessibilityRole="button"
                accessibilityLabel={`Remove location ${index + 1}`}
                hitSlop={8}>
                <Text style={{ color: theme.danger, fontWeight: '600' }}>Remove</Text>
              </Pressable>
            </View>
            {(
              [
                ['path', 'Path', '/api', 'default'],
                ['forward_host', 'Host', '192.168.0.50', 'url'],
                ['forward_port', 'Port', '80', 'number-pad'],
                ['forward_path', 'Forward path', '/optional', 'url'],
              ] as const
            ).map(([name, label, placeholder, keyboardType]) => (
              <Field key={name} label={label} error={errors.locations?.[index]?.[name]?.message}>
                <Controller
                  control={control}
                  name={`locations.${index}.${name}`}
                  render={({ field }) => (
                    <TextInput
                      {...input({
                        keyboardType,
                        placeholder,
                        accessibilityLabel: `Location ${index + 1} ${label}`,
                      })}
                      value={field.value}
                      onChangeText={field.onChange}
                      onBlur={field.onBlur}
                    />
                  )}
                />
              </Field>
            ))}
            <Field label="Scheme">
              <Controller
                control={control}
                name={`locations.${index}.forward_scheme`}
                render={({ field }) => (
                  <Segmented
                    options={SCHEMES}
                    value={field.value}
                    onChange={field.onChange}
                    accessibilityLabel={`Location ${index + 1} scheme`}
                  />
                )}
              />
            </Field>
            <Field label="Advanced config" stacked>
              <Controller
                control={control}
                name={`locations.${index}.advanced_config`}
                render={({ field }) => (
                  <TextInput
                    {...input({
                      multiline: true,
                      accessibilityLabel: `Location ${index + 1} advanced config`,
                      placeholder: '# nginx directives',
                    })}
                    style={[
                      formStyles.input,
                      formStyles.mono,
                      styles.shortMono,
                      { color: theme.text },
                    ]}
                    value={field.value}
                    onChangeText={field.onChange}
                  />
                )}
              />
            </Field>
          </View>
        ))}
        <Pressable
          onPress={() => locations.append(emptyLocation())}
          accessibilityRole="button"
          style={styles.addLocation}>
          <Text style={{ color: theme.tint, fontSize: 17 }}>+ Add location</Text>
        </Pressable>
      </Section>

      <Section
        title="Advanced"
        footer="Custom nginx directives added to this host's server block. A mistake here can take the host offline.">
        <Controller
          control={control}
          name="advanced_config"
          render={({ field }) => (
            <TextInput
              {...input({
                multiline: true,
                accessibilityLabel: 'Advanced nginx configuration',
                placeholder: '# e.g.\nclient_max_body_size 100m;',
              })}
              style={[formStyles.input, formStyles.mono, styles.mono, { color: theme.text }]}
              value={field.value}
              onChangeText={field.onChange}
            />
          )}
        />
      </Section>

      {save.error && <ErrorView error={save.error} />}
      <View style={styles.buttons}>
        <Button
          label={isSubmitting ? 'Saving…' : host ? 'Save changes' : 'Create proxy host'}
          onPress={submit}
          disabled={isSubmitting}
        />
      </View>
    </ScrollView>
  );
}

type BoolField =
  | 'caching_enabled'
  | 'block_exploits'
  | 'allow_websocket_upgrade'
  | 'ssl_forced'
  | 'http2_support'
  | 'hsts_enabled'
  | 'hsts_subdomains'
  | 'trust_forwarded_proto';

function BoolRow({
  control,
  name,
  label,
  disabled,
  hint,
}: {
  control: Control<ProxyHostFormInput, unknown, ProxyHostFormOutput>;
  name: BoolField;
  label: string;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <ToggleRow
          label={label}
          value={!disabled && field.value}
          onChange={field.onChange}
          disabled={disabled}
          hint={hint}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.three,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: Spacing.six,
  },
  note: { fontSize: 13, marginHorizontal: Spacing.three },
  location: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: Spacing.two },
  locationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
  },
  locationTitle: { fontSize: 13, fontWeight: '600' },
  addLocation: { padding: Spacing.three },
  mono: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.three },
  shortMono: { minHeight: 60 },
  buttons: { gap: Spacing.three, marginTop: Spacing.three },
});
