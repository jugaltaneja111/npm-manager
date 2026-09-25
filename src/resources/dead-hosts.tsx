import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { deadHostApi } from '@/api/dead-hosts';
import type { DeadHost, DeadHostInput } from '@/api/schemas';
import { CodeSection, DetailPage, SslSection, StatusSection } from '@/components/detail-parts';
import { Section } from '@/components/form-controls';
import { AdvancedSection, FormShell, TextField, useSubmitState } from '@/components/form-shell';
import { OfflineBadge, SslBadge } from '@/components/row-badges';
import { SslFormSection } from '@/components/ssl-form-section';
import { hostStatus, isOffline } from '@/lib/host-status';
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
    badges:
      h.certificate_id > 0 || isOffline(h) ? (
        <>
          {h.certificate_id > 0 && <SslBadge />}
          {isOffline(h) && <OfflineBadge />}
        </>
      ) : undefined,
  }),
  Detail: ({ item, onToggle, onEdit, onDelete }) => (
    <DetailPage
      titles={item.domain_names}
      subtitle="Every request gets 404 Not Found"
      onEdit={onEdit}
      onDelete={onDelete}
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
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DeadHostFormInput, unknown, DeadHostFormOutput>({
    resolver: zodResolver(deadHostFormSchema),
    defaultValues: deadHostDefaults(item),
  });
  const submit = handleSubmit(async (v) => {
    if (await submitState.run(() => save(deadHostPayload(v)))) onDone();
  });
  return (
    <FormShell
      submitLabel={item ? 'Save changes' : 'Create 404 host'}
      onSubmit={submit}
      submitting={isSubmitting}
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
