import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import {
  ActivityIndicator,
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
import { useSaveWithCertificate } from '@/hooks/use-certificates';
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
import {
  Button,
  Field,
  formStyles,
  PickerRow,
  Section,
  Segmented,
  useBoxedInput,
} from './form-controls';
import { AdvancedSection, CERTIFICATE_BUSY_TEXT, useSubmitState } from './form-shell';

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
  const boxed = useBoxedInput();
  const save = useSaveProxyHost(serverId, session);
  const withCert = useSaveWithCertificate(serverId, session);
  const submitState = useSubmitState();
  const accessLists = useAccessListOptions(serverId, session);

  const {
    control,
    handleSubmit,
    setValue,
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
    placeholderTextColor: theme.placeholder,
    autoCapitalize: 'none',
    autoCorrect: false,
    style: [formStyles.input, { color: theme.text }],
    ...extra,
  });

  const submit = handleSubmit(async (values) => {
    let saved: ProxyHost | undefined;
    // Errors are shown below the form; it stays open for another try.
    const ok = await submitState.run(() =>
      withCert.run(
        values,
        values.domains,
        (id) => setValue('certificate_id', id),
        async (v) => {
          saved = await save.mutateAsync({ id: host?.id, body: toPayload(v) });
        },
      ),
    );
    if (ok && saved) onDone(saved);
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
                  placeholder: 'e.g. app.example.com',
                })}
                style={[formStyles.input, formStyles.multiline, boxed, { color: theme.text }]}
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
                      boxed,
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

      <AdvancedSection control={control} />

      {submitState.error ? <ErrorView error={submitState.error} /> : null}
      {isSubmitting && withCert.requesting && (
        <View style={styles.busy} accessibilityLiveRegion="polite">
          <ActivityIndicator />
          <Text style={[styles.busyText, { color: theme.textSecondary }]}>
            {CERTIFICATE_BUSY_TEXT}
          </Text>
        </View>
      )}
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
  shortMono: { minHeight: 60 },
  busy: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center', padding: Spacing.three },
  busyText: { flex: 1, fontSize: 14 },
  buttons: { gap: Spacing.three, marginTop: Spacing.three },
});
