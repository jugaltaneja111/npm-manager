import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import {
  Controller,
  useFieldArray,
  useForm,
  type Control,
  type FieldErrors,
} from 'react-hook-form';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ProxyHost } from '@/api/schemas';
import type { NpmSession } from '@/api/session';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useSaveWithCertificate } from '@/hooks/use-certificates';
import { useAccessListOptions, useSaveProxyHost } from '@/hooks/use-proxy-hosts';
import { useTheme } from '@/hooks/use-theme';
import { useUnsavedChangesWarning } from '@/hooks/use-unsaved-changes';
import {
  emptyLocation,
  formDefaults,
  proxyHostFormSchema,
  toPayload,
  type ProxyHostFormInput,
  type ProxyHostFormOutput,
} from '@/lib/proxy-host-form';

import { ErrorView } from './error-view';
import { FormScrollView, useErrorAnchor, useSubmitAttempt } from './form-scroll';
import { CERTIFICATE_BUSY_TEXT, useSubmitState } from './form-shell';
import { Icon } from './icon';
import { SslTab } from './ssl-tab';
import {
  BoundSwitch,
  BoxInput,
  BoxTextField,
  FormCard,
  FormFooter,
  FormTabs,
  Note,
  OutlineButton,
  SelectBox,
  SubHeading,
} from './web-form';

const SCHEMES = [
  { value: 'http' as const, label: 'http' },
  { value: 'https' as const, label: 'https' },
];

type Tab = 'details' | 'locations' | 'ssl' | 'advanced';

/** Which tab each field lives on, so a failed save can jump to the first problem. */
const TAB_FIELDS: Record<Tab, (keyof ProxyHostFormInput)[]> = {
  details: ['domains', 'forward_scheme', 'forward_host', 'forward_port', 'access_list_id'],
  locations: ['locations'],
  ssl: [
    'certificate_id',
    'ssl_forced',
    'http2_support',
    'hsts_enabled',
    'hsts_subdomains',
    'le_challenge',
    'le_dns_provider',
    'le_dns_credentials',
    'le_propagation',
    'trust_forwarded_proto',
  ],
  advanced: ['advanced_config'],
};
const TABS = Object.keys(TAB_FIELDS) as Tab[];
const tabHasError = (tab: Tab, errors: FieldErrors<ProxyHostFormInput>) =>
  TAB_FIELDS[tab].some((f) => errors[f]);

/** Laid out like NPM's own "Add Proxy Host" dialog: Details, Custom Locations, SSL, Advanced. */
export function ProxyHostForm({
  serverId,
  session,
  host,
  onDone,
  onCancel,
}: {
  serverId: string;
  session: NpmSession;
  host?: ProxyHost;
  onDone: (saved: ProxyHost) => void;
  onCancel?: () => void;
}) {
  const theme = useTheme();
  const save = useSaveProxyHost(serverId, session);
  const withCert = useSaveWithCertificate(serverId, session);
  const submitState = useSubmitState();
  const accessLists = useAccessListOptions(serverId, session);
  const accessOptions = [
    { value: 0, label: 'Publicly Accessible' },
    ...(accessLists.data ?? []).map((a) => ({ value: a.id, label: a.name })),
  ];
  const [tab, setTab] = useState<Tab>('details');
  const { attempt, attempted } = useSubmitAttempt();

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting, isDirty, isSubmitSuccessful },
  } = useForm<ProxyHostFormInput, unknown, ProxyHostFormOutput>({
    resolver: zodResolver(proxyHostFormSchema),
    defaultValues: formDefaults(host),
  });
  const locations = useFieldArray({ control, name: 'locations' });
  useUnsavedChangesWarning(isDirty && !isSubmitting && !isSubmitSuccessful);

  const submit = handleSubmit(
    async (values) => {
      let saved: ProxyHost | undefined;
      // Errors are shown above the footer; the form stays open for another try.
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
    },
    // Show the first tab with a problem; the tab labels turn red too.
    (errs) =>
      setTab((current) =>
        tabHasError(current, errs) ? current : (TABS.find((t) => tabHasError(t, errs)) ?? current),
      ),
  );

  return (
    <FormScrollView
      attempt={attempt}
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}>
      <FormCard>
        <FormTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'details', label: 'Details', hasError: tabHasError('details', errors) },
            {
              value: 'locations',
              label: locations.fields.length
                ? `Custom Locations (${locations.fields.length})`
                : 'Custom Locations',
              hasError: tabHasError('locations', errors),
            },
            { value: 'ssl', label: 'SSL', hasError: tabHasError('ssl', errors) },
            {
              value: 'advanced',
              icon: 'settings',
              accessibilityLabel: 'Advanced',
              hasError: tabHasError('advanced', errors),
            },
          ]}
        />

        <View style={styles.body}>
          {tab === 'details' && (
            <>
              <BoxTextField
                control={control}
                name="domains"
                label="Domain Names"
                error={errors.domains?.message}
                hint="One per line. Wildcards such as *.example.com are allowed."
                multiline
                keyboardType="url"
                placeholder="e.g. app.example.com"
              />
              <Controller
                control={control}
                name="forward_scheme"
                render={({ field }) => (
                  <SelectBox
                    label="Scheme"
                    value={field.value}
                    options={SCHEMES}
                    onChange={field.onChange}
                  />
                )}
              />
              <BoxTextField
                control={control}
                name="forward_host"
                label="Forward Hostname / IP"
                error={errors.forward_host?.message}
                keyboardType="url"
                placeholder="e.g. 192.168.0.50 or container-name"
              />
              <BoxTextField
                control={control}
                name="forward_port"
                label="Forward Port"
                error={errors.forward_port?.message}
                keyboardType="number-pad"
                placeholder="e.g. 8080"
              />
              <Controller
                control={control}
                name="access_list_id"
                render={({ field }) => (
                  <SelectBox
                    label="Access List"
                    value={field.value}
                    options={accessOptions}
                    onChange={field.onChange}
                  />
                )}
              />
              <View>
                <SubHeading>Options</SubHeading>
                <BoundSwitch control={control} name="caching_enabled" label="Cache Assets" />
                <BoundSwitch
                  control={control}
                  name="block_exploits"
                  label="Block Common Exploits"
                />
                <BoundSwitch
                  control={control}
                  name="allow_websocket_upgrade"
                  label="Websockets Support"
                />
              </View>
            </>
          )}

          {tab === 'locations' && (
            <>
              {locations.fields.map((f, index) => (
                <LocationCard
                  key={f.id}
                  control={control}
                  index={index}
                  errors={errors}
                  initiallyAdvanced={!!f.advanced_config}
                  accessOptions={accessOptions}
                  onDelete={() => locations.remove(index)}
                />
              ))}
              <View style={locations.fields.length ? undefined : styles.emptyLocations}>
                {!locations.fields.length && (
                  <Note>Send a path such as /api to a different upstream than the host.</Note>
                )}
                <OutlineButton
                  label="Add Location"
                  small={locations.fields.length > 0}
                  onPress={() => locations.append(emptyLocation())}
                />
              </View>
            </>
          )}

          {tab === 'ssl' && (
            <SslTab
              control={control}
              serverId={serverId}
              session={session}
              currentCertificateName={host?.certificate?.nice_name}
              advanced={
                <BoundSwitch
                  control={control}
                  name="trust_forwarded_proto"
                  label="Trust Upstream Forwarded Proto Headers"
                  hint="Use when another proxy in front of NPM sets X-Forwarded-Proto."
                />
              }
            />
          )}

          {tab === 'advanced' && (
            <BoxTextField
              control={control}
              name="advanced_config"
              label="Custom Nginx Configuration"
              hint="Added to this host's server block. A mistake here can take the host offline."
              mono
              multiline
              placeholder="# nginx directives"
            />
          )}

          {submitState.error ? <ErrorView error={submitState.error} /> : null}
          {isSubmitting && withCert.requesting && (
            <View style={styles.busy} accessibilityLiveRegion="polite">
              <ActivityIndicator />
              <Text style={[styles.busyText, { color: theme.textSecondary }]}>
                {CERTIFICATE_BUSY_TEXT}
              </Text>
            </View>
          )}
        </View>

        <FormFooter onCancel={onCancel} onSave={attempted(submit)} saving={isSubmitting} />
      </FormCard>
    </FormScrollView>
  );
}

/** One custom location, boxed like NPM's; the gear shows its own nginx config. */
function LocationCard({
  control,
  index,
  errors,
  initiallyAdvanced,
  accessOptions,
  onDelete,
}: {
  control: Control<ProxyHostFormInput, unknown, ProxyHostFormOutput>;
  index: number;
  errors: FieldErrors<ProxyHostFormInput>;
  initiallyAdvanced: boolean;
  accessOptions: { value: number; label: string }[];
  onDelete: () => void;
}) {
  const theme = useTheme();
  const [advanced, setAdvanced] = useState(initiallyAdvanced);
  const err = errors.locations?.[index];
  const n = index + 1;
  const pathAnchor = useErrorAnchor(!!err?.path);

  return (
    <View style={[styles.location, { borderColor: theme.inputBorder }]}>
      <View ref={pathAnchor} style={styles.locationTop}>
        <View style={styles.flex}>
          <Controller
            control={control}
            name={`locations.${index}.path`}
            render={({ field }) => (
              <BoxInput
                prefix="Location"
                accessibilityLabel={`Location ${n} Path`}
                placeholder="/path"
                invalid={!!err?.path}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </View>
        <Pressable
          onPress={() => setAdvanced((a) => !a)}
          accessibilityRole="button"
          accessibilityLabel={`Location ${n} advanced config`}
          accessibilityState={{ expanded: advanced }}
          style={({ pressed }) => [
            styles.gear,
            {
              borderColor: theme.inputBorder,
              backgroundColor: advanced ? theme.backgroundSelected : 'transparent',
              opacity: pressed ? 0.6 : 1,
            },
          ]}>
          <Icon name="settings" size={20} color={theme.text} />
        </Pressable>
      </View>
      {err?.path?.message ? (
        <Text style={[styles.error, { color: theme.danger }]}>{err.path.message}</Text>
      ) : null}
      {advanced && (
        <BoxTextField
          control={control}
          name={`locations.${index}.advanced_config`}
          accessibilityLabel={`Location ${n} nginx config`}
          mono
          multiline
          placeholder="# nginx directives for this location"
        />
      )}
      <Controller
        control={control}
        name={`locations.${index}.forward_scheme`}
        render={({ field }) => (
          <SelectBox
            label="Scheme"
            accessibilityLabel={`Location ${n} Scheme`}
            value={field.value}
            options={SCHEMES}
            onChange={field.onChange}
          />
        )}
      />
      <BoxTextField
        control={control}
        name={`locations.${index}.forward_host`}
        label="Forward Hostname / IP"
        accessibilityLabel={`Location ${n} Host`}
        error={err?.forward_host?.message}
        keyboardType="url"
        placeholder="e.g. 10.0.0.1/path/"
      />
      <BoxTextField
        control={control}
        name={`locations.${index}.forward_port`}
        label="Forward Port"
        accessibilityLabel={`Location ${n} Port`}
        error={err?.forward_port?.message}
        keyboardType="number-pad"
        placeholder="80"
      />
      <Controller
        control={control}
        name={`locations.${index}.access_list_id`}
        render={({ field }) => (
          <SelectBox
            label="Access List"
            accessibilityLabel={`Location ${n} Access List`}
            value={field.value}
            options={accessOptions}
            onChange={field.onChange}
            hint="Per-path access lists need NPM 2.16 or later."
          />
        )}
      />
      <Pressable
        onPress={onDelete}
        accessibilityRole="button"
        accessibilityLabel={`Delete location ${n}`}
        hitSlop={8}
        style={styles.delete}>
        <Text style={{ color: theme.danger, fontSize: 16 }}>Delete</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.three,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: Spacing.six,
  },
  body: { padding: Spacing.three, gap: Spacing.three + 4 },
  flex: { flex: 1 },
  emptyLocations: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.three },
  location: {
    borderWidth: 1,
    borderRadius: 10,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  locationTop: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  gear: {
    width: 48,
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { fontSize: 13, marginTop: -Spacing.two },
  delete: { alignSelf: 'flex-start' },
  busy: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  busyText: { flex: 1, fontSize: 14 },
});
