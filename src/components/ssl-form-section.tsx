import {
  useController,
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from 'react-hook-form';

import type { NpmSession } from '@/api/session';
import { useCertificateOptions } from '@/hooks/use-proxy-hosts';
import { daysUntil, parseNpmDate } from '@/lib/dates';

import { PickerRow, Section, ToggleRow } from './form-controls';

/**
 * Certificate picker plus the SSL switches (gated on a certificate, HSTS subdomains on HSTS).
 * Works with any form whose values include the SslFormValues fields.
 */
export function SslFormSection<T extends FieldValues>({
  control,
  serverId,
  session,
  currentCertificateName,
  flags = true,
  children,
}: {
  control: Control<T, unknown, FieldValues>;
  serverId: string;
  session: NpmSession;
  currentCertificateName?: string;
  /** Streams only take a certificate (TLS termination), no HTTP flags. */
  flags?: boolean;
  children?: React.ReactNode;
}) {
  const certs = useCertificateOptions(serverId, session);
  const cert = useController({ control, name: 'certificate_id' as Path<T> });
  const hsts = useWatch({ control, name: 'hsts_enabled' as Path<T> }) as boolean | undefined;
  const certificateId = cert.field.value as number;
  const hasCert = certificateId > 0;

  const options = [
    { value: 0, label: 'None' },
    ...(certs.data ?? []).map((c) => {
      const ms = parseNpmDate(c.expires_on);
      const days = ms !== null ? daysUntil(ms) : null;
      const suffix = days === null ? '' : days < 0 ? ' (expired)' : ` (${days}d left)`;
      return { value: c.id, label: `${c.nice_name || c.domain_names.join(', ')}${suffix}` };
    }),
  ];
  // Keep the current selection visible even before the list has loaded.
  if (hasCert && !options.some((o) => o.value === certificateId)) {
    options.push({ value: certificateId, label: currentCertificateName ?? `#${certificateId}` });
  }

  return (
    <Section
      title="SSL"
      footer={
        hasCert || !flags
          ? undefined
          : 'Choose a certificate to enable the SSL options. Request new certificates on the Certificates screen.'
      }>
      <PickerRow
        label="Certificate"
        value={certificateId}
        options={options}
        onChange={cert.field.onChange}
      />
      {flags && (
        <>
          <Bool control={control} name="ssl_forced" label="Force SSL" disabled={!hasCert} />
          <Bool control={control} name="http2_support" label="HTTP/2 support" disabled={!hasCert} />
          <Bool control={control} name="hsts_enabled" label="HSTS enabled" disabled={!hasCert} />
          <Bool
            control={control}
            name="hsts_subdomains"
            label="HSTS subdomains"
            disabled={!hasCert || !hsts}
          />
        </>
      )}
      {children}
    </Section>
  );
}

/** Switch bound to a boolean form field; shows "off" while disabled. */
export function Bool<T extends FieldValues>({
  control,
  name,
  label,
  disabled,
  hint,
}: {
  control: Control<T, unknown, FieldValues>;
  name: string;
  label: string;
  disabled?: boolean;
  hint?: string;
}) {
  const { field } = useController({ control, name: name as Path<T> });
  return (
    <ToggleRow
      label={label}
      value={!disabled && !!field.value}
      onChange={field.onChange}
      disabled={disabled}
      hint={hint}
    />
  );
}
