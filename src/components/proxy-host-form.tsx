import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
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
import { useAccessListOptions, useSaveProxyHost } from '@/hooks/use-proxy-hosts';
import { useTheme } from '@/hooks/use-theme';
import {
  emptyLocation,
  formDefaults,
  proxyHostFormSchema,
  toPayload,
  type ProxyHostFormInput,
  type ProxyHostFormOutput,
} from '@/lib/proxy-host-form';

import { ErrorView } from './error-view';
import { Bool, SslFormSection } from './ssl-form-section';
import { Button, Field, formStyles, PickerRow, Section, Segmented } from './form-controls';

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
        <Bool control={control} name="caching_enabled" label="Cache assets" />
        <Bool control={control} name="block_exploits" label="Block common exploits" />
        <Bool control={control} name="allow_websocket_upgrade" label="Websockets support" />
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

      <SslFormSection
        control={control}
        serverId={serverId}
        session={session}
        currentCertificateName={host?.certificate?.nice_name}>
        <Bool
          control={control}
          name="trust_forwarded_proto"
          label="Trust upstream forwarded proto"
          hint="Use when another proxy in front sets X-Forwarded-Proto"
        />
      </SslFormSection>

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
