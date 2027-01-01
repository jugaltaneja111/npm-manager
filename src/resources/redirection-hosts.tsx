import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';

import { redirectionHostApi } from '@/api/redirection-hosts';
import type { RedirectionHost, RedirectionHostInput } from '@/api/schemas';
import {
  CodeSection,
  DetailPage,
  Flag,
  Row,
  SslSection,
  StatusSection,
  Value,
} from '@/components/detail-parts';
import { Field, PickerRow, Section, Segmented } from '@/components/form-controls';
import {
  AdvancedSection,
  CERTIFICATE_BUSY_TEXT,
  FormShell,
  TextField,
  useSubmitState,
} from '@/components/form-shell';
import { useSaveWithCertificate } from '@/hooks/use-certificates';
import { OfflineBadge, SslBadge } from '@/components/row-badges';
import { Bool, SslFormSection } from '@/components/ssl-form-section';
import { hostStatus, isOffline } from '@/lib/host-status';
import { hostA11ySummary } from '@/lib/host-summary';
import {
  HTTP_CODES,
  redirectionAccessors,
  redirectionDefaults,
  redirectionFormSchema,
  redirectionPayload,
  redirectionTarget,
  type RedirectionFormInput,
  type RedirectionFormOutput,
} from '@/lib/host-forms';

import type { HostDef } from './types';

const SCHEMES = [
  { value: 'auto' as const, label: 'auto' },
  { value: 'http' as const, label: 'http' },
  { value: 'https' as const, label: 'https' },
];

const title = (h: RedirectionHost) => h.domain_names[0] ?? `Redirection #${h.id}`;

export const redirectionHosts: HostDef<RedirectionHost, RedirectionHostInput> = {
  key: 'redirection-hosts',
  hostType: 'redirection',
  api: redirectionHostApi,
  noun: 'redirection hosts',
  singular: 'redirection host',
  title,
  accessors: redirectionAccessors,
  searchPlaceholder: 'Search domains or targets',
  describe: (h) => ({
    title: title(h),
    extra: h.domain_names.length - 1,
    subtitle: redirectionTarget(h),
    status: hostStatus(h),
    enabled: h.enabled,
    a11ySummary: hostA11ySummary({
      title: title(h),
      extra: h.domain_names.length - 1,
      detail: `redirects to ${h.forward_domain_name} with code ${h.forward_http_code}`,
      status: hostStatus(h),
      ssl: h.certificate_id > 0,
    }),
    badges:
      h.certificate_id > 0 || isOffline(h) ? (
        <>
          {h.certificate_id > 0 && <SslBadge />}
          {isOffline(h) && <OfflineBadge />}
        </>
      ) : undefined,
  }),
  Detail: ({ item, onToggle, onEdit, onDelete, onLogs }) => (
    <DetailPage
      titles={item.domain_names}
      subtitle={redirectionTarget(item)}
      onEdit={onEdit}
      onDelete={onDelete}
      onLogs={onLogs}
      deleteLabel="Delete redirection host">
      <StatusSection item={item} onToggle={onToggle} />
      <Section title="Redirect">
        <Row label="HTTP code">
          <Value>
            {HTTP_CODES.find((c) => c.value === item.forward_http_code)?.label ??
              item.forward_http_code}
          </Value>
        </Row>
        <Row label="Scheme">
          <Value>{item.forward_scheme}</Value>
        </Row>
        <Row label="Forward domain">
          <Value>{item.forward_domain_name}</Value>
        </Row>
        <Flag label="Preserve path" on={item.preserve_path} />
        <Flag label="Block common exploits" on={item.block_exploits} />
      </Section>
      <SslSection item={item} />
      <CodeSection title="Advanced config" code={item.advanced_config} />
    </DetailPage>
  ),
  Form: RedirectionForm,
};

function RedirectionForm({
  serverId,
  session,
  item,
  save,
  onDone,
}: Parameters<HostDef<RedirectionHost, RedirectionHostInput>['Form']>[0]) {
  const submitState = useSubmitState();
  const withCert = useSaveWithCertificate(serverId, session);
  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting, isDirty, isSubmitSuccessful },
  } = useForm<RedirectionFormInput, unknown, RedirectionFormOutput>({
    resolver: zodResolver(redirectionFormSchema),
    defaultValues: redirectionDefaults(item),
  });
  const submit = handleSubmit(async (v) => {
    const saved = await submitState.run(() =>
      withCert.run(
        v,
        v.domains,
        (id) => setValue('certificate_id', id),
        (values) => save(redirectionPayload(values)),
      ),
    );
    if (saved) onDone();
  });

  return (
    <FormShell
      submitLabel={item ? 'Save changes' : 'Create redirection host'}
      onSubmit={submit}
      submitting={isSubmitting}
      busyText={withCert.requesting ? CERTIFICATE_BUSY_TEXT : undefined}
      dirty={isDirty && !isSubmitSuccessful}
      error={submitState.error}>
      <Section
        title="Details"
        footer="One domain per line. Wildcards such as *.example.com are allowed.">
        <TextField
          control={control}
          name="domains"
          label="Domain names"
          error={errors.domains?.message}
          stacked
          multiline
          keyboardType="url"
          placeholder={'old.example.com\nwww.old.example.com'}
        />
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
        <TextField
          control={control}
          name="forward_domain_name"
          label="Forward domain"
          error={errors.forward_domain_name?.message}
          keyboardType="url"
          placeholder="new.example.com"
        />
        <Controller
          control={control}
          name="forward_http_code"
          render={({ field }) => (
            <PickerRow
              label="HTTP code"
              value={field.value}
              options={HTTP_CODES}
              onChange={field.onChange}
            />
          )}
        />
        <Bool control={control} name="preserve_path" label="Preserve path" />
        <Bool control={control} name="block_exploits" label="Block common exploits" />
      </Section>
      <SslFormSection
        control={control}
        serverId={serverId}
        session={session}
        currentCertificateName={item?.certificate?.nice_name}
      />
      <AdvancedSection control={control} />
    </FormShell>
  );
}
