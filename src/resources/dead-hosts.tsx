import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { deadHostApi } from '@/api/dead-hosts';
import type { DeadHost, DeadHostInput } from '@/api/schemas';
import { CodeSection, DetailPage, SslSection, StatusSection } from '@/components/detail-parts';
import { Section } from '@/components/form-controls';
import {
  AdvancedSection,
  CERTIFICATE_BUSY_TEXT,
  FormShell,
  TextField,
  useSubmitState,
} from '@/components/form-shell';
import { useSaveWithCertificate } from '@/hooks/use-certificates';
import { OfflineBadge, SslBadge } from '@/components/row-badges';
import { SslFormSection } from '@/components/ssl-form-section';
import { hostStatus, isOffline } from '@/lib/host-status';
import { hostA11ySummary } from '@/lib/host-summary';
import {
  deadHostAccessors,
  deadHostDefaults,
  deadHostFormSchema,
  deadHostPayload,
  type DeadHostFormInput,
  type DeadHostFormOutput,
} from '@/lib/host-forms';

import type { HostDef } from './types';

const title = (h: DeadHost) => h.domain_names[0] ?? `404 host #${h.id}`;

export const deadHosts: HostDef<DeadHost, DeadHostInput> = {
  key: 'dead-hosts',
  hostType: 'dead',
  api: deadHostApi,
  noun: '404 hosts',
  singular: '404 host',
  title,
  accessors: deadHostAccessors,
  searchPlaceholder: 'Search domains',
  describe: (h) => ({
    title: title(h),
    extra: h.domain_names.length - 1,
    subtitle: 'Responds 404 Not Found',
    status: hostStatus(h),
    enabled: h.enabled,
    a11ySummary: hostA11ySummary({
      title: title(h),
      extra: h.domain_names.length - 1,
      detail: 'responds 404 Not Found',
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
      subtitle="Every request gets 404 Not Found"
      onEdit={onEdit}
      onDelete={onDelete}
      onLogs={onLogs}
      deleteLabel="Delete 404 host">
      <StatusSection item={item} onToggle={onToggle} />
      <SslSection item={item} />
      <CodeSection title="Advanced config" code={item.advanced_config} />
    </DetailPage>
  ),
  Form: DeadHostForm,
};

function DeadHostForm({
  serverId,
  session,
  item,
  save,
  onDone,
}: Parameters<HostDef<DeadHost, DeadHostInput>['Form']>[0]) {
  const submitState = useSubmitState();
  const withCert = useSaveWithCertificate(serverId, session);
  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting, isDirty, isSubmitSuccessful },
  } = useForm<DeadHostFormInput, unknown, DeadHostFormOutput>({
    resolver: zodResolver(deadHostFormSchema),
    defaultValues: deadHostDefaults(item),
  });
  const submit = handleSubmit(async (v) => {
    const saved = await submitState.run(() =>
      withCert.run(
        v,
        v.domains,
        (id) => setValue('certificate_id', id),
        (values) => save(deadHostPayload(values)),
      ),
    );
    if (saved) onDone();
  });
  return (
    <FormShell
      submitLabel={item ? 'Save changes' : 'Create 404 host'}
      onSubmit={submit}
      submitting={isSubmitting}
      busyText={withCert.requesting ? CERTIFICATE_BUSY_TEXT : undefined}
      dirty={isDirty && !isSubmitSuccessful}
      error={submitState.error}>
      <Section
        title="Details"
        footer="One domain per line. Every request to these domains gets a 404.">
        <TextField
          control={control}
          name="domains"
          label="Domain names"
          error={errors.domains?.message}
          stacked
          multiline
          keyboardType="url"
          placeholder="old.example.com"
        />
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
