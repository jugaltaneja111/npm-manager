import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { View } from 'react-native';

import type { Stream, StreamInput } from '@/api/schemas';
import { streamApi } from '@/api/streams';
import { ErrorView } from '@/components/error-view';
import { DetailPage, Flag, Row, SslSection, StatusSection, Value } from '@/components/detail-parts';
import { Section } from '@/components/form-controls';
import { useErrorAnchor } from '@/components/form-scroll';
import { FormShell, TextField, useSubmitState } from '@/components/form-shell';
import { OfflineBadge, SslBadge, TextBadge } from '@/components/row-badges';
import { Bool, SslFormSection } from '@/components/ssl-form-section';
import { hostStatus, isOffline } from '@/lib/host-status';
import { hostA11ySummary } from '@/lib/host-summary';
import {
  streamAccessors,
  streamDefaults,
  streamFormSchema,
  streamPayload,
  streamProtocols,
  type StreamFormInput,
  type StreamFormOutput,
} from '@/lib/host-forms';

import type { HostDef } from './types';

const title = (s: Stream) => `Port ${s.incoming_port}`;
const target = (s: Stream) => `→ ${s.forwarding_host}:${s.forwarding_port}`;

export const streams: HostDef<Stream, StreamInput> = {
  key: 'streams',
  hostType: 'stream',
  api: streamApi,
  noun: 'streams',
  singular: 'stream',
  title,
  accessors: streamAccessors,
  searchPlaceholder: 'Search ports or targets',
  describe: (s) => ({
    title: title(s),
    subtitle: target(s),
    status: hostStatus(s),
    enabled: s.enabled,
    a11ySummary: hostA11ySummary({
      title: title(s),
      detail: `${streamProtocols(s)}, forwards to ${s.forwarding_host}:${s.forwarding_port}`,
      status: hostStatus(s),
      ssl: s.certificate_id > 0,
    }),
    badges: (
      <>
        <TextBadge text={streamProtocols(s)} />
        {s.certificate_id > 0 && <SslBadge />}
        {isOffline(s) && <OfflineBadge />}
      </>
    ),
  }),
  Detail: ({ item, onToggle, onEdit, onDelete, onLogs }) => (
    <DetailPage
      titles={[title(item)]}
      subtitle={`${streamProtocols(item)} ${target(item)}`}
      onEdit={onEdit}
      onDelete={onDelete}
      onLogs={onLogs}
      deleteLabel="Delete stream">
      <StatusSection item={item} onToggle={onToggle} />
      <Section title="Forwarding">
        <Row label="Incoming port">
          <Value>{item.incoming_port}</Value>
        </Row>
        <Row label="Forward to">
          <Value>
            {item.forwarding_host}:{item.forwarding_port}
          </Value>
        </Row>
        <Flag label="TCP" on={item.tcp_forwarding} />
        <Flag label="UDP" on={item.udp_forwarding} />
      </Section>
      <SslSection item={item} flags={false} />
    </DetailPage>
  ),
  Form: StreamForm,
};

function StreamForm({
  serverId,
  session,
  item,
  save,
  onDone,
}: Parameters<HostDef<Stream, StreamInput>['Form']>[0]) {
  const submitState = useSubmitState();
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty, isSubmitSuccessful },
  } = useForm<StreamFormInput, unknown, StreamFormOutput>({
    resolver: zodResolver(streamFormSchema),
    defaultValues: streamDefaults(item),
  });
  const submit = handleSubmit(async (v) => {
    if (await submitState.run(() => save(streamPayload(v)))) onDone();
  });
  return (
    <FormShell
      submitLabel={item ? 'Save changes' : 'Create stream'}
      onSubmit={submit}
      submitting={isSubmitting}
      dirty={isDirty && !isSubmitSuccessful}
      error={submitState.error}>
      <Section
        title="Forwarding"
        footer="The incoming port must be published by the NPM container (docker ports) to be reachable.">
        <TextField
          control={control}
          name="incoming_port"
          label="Incoming port"
          error={errors.incoming_port?.message}
          keyboardType="number-pad"
          placeholder="2222"
        />
        <TextField
          control={control}
          name="forwarding_host"
          label="Forward host"
          error={errors.forwarding_host?.message}
          keyboardType="url"
          placeholder="192.168.0.60"
        />
        <TextField
          control={control}
          name="forwarding_port"
          label="Forward port"
          error={errors.forwarding_port?.message}
          keyboardType="number-pad"
          placeholder="22"
        />
        <Bool control={control} name="tcp_forwarding" label="TCP forwarding" />
        <Bool control={control} name="udp_forwarding" label="UDP forwarding" />
      </Section>
      {errors.udp_forwarding?.message && <ErrorText text={errors.udp_forwarding.message} />}
      <SslFormSection
        control={control}
        serverId={serverId}
        session={session}
        currentCertificateName={item?.certificate?.nice_name}
        flags={false}
      />
      {errors.certificate_id?.message && <ErrorText text={errors.certificate_id.message} />}
    </FormShell>
  );
}

function ErrorText({ text }: { text: string }) {
  const anchor = useErrorAnchor(true);
  return (
    <View ref={anchor}>
      <ErrorView error={new Error(text)} />
    </View>
  );
}
