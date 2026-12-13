import {
  useController,
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from 'react-hook-form';

import type { NpmSession } from '@/api/session';
import { useCertificateOptions } from '@/hooks/use-proxy-hosts';
import { providerLabel } from '@/lib/certificate-form';
import { daysUntil, formatNpmDateTime, parseNpmDate } from '@/lib/dates';
import { NEW_CERTIFICATE } from '@/lib/form-fields';

import { PickerRow, Section, ToggleRow, type PickerOption } from './form-controls';
import { LetsEncryptFields } from './lets-encrypt-fields';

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
  const cert = useController({ control, name: 'certificate_id' as Path<T> });
  const hsts = useWatch({ control, name: 'hsts_enabled' as Path<T> }) as boolean | undefined;
  const leChallenge = useWatch({ control, name: 'le_challenge' as Path<T> }) as string | undefined;
  const certificateId = cert.field.value as number;
  const isNew = certificateId === NEW_CERTIFICATE;
  const hasCert = certificateId > 0 || isNew;
  // Streams can't request certificates inline (NPM's stream form doesn't either).
  const options = useCertificatePickerOptions(serverId, session, {
    allowNew: flags,
    currentId: certificateId,
    currentName: currentCertificateName,
  });

  return (
    <Section
      title="SSL"
      footer={
        isNew
          ? `Requested for this host's domains when you save, using your NPM account email. ${
              leChallenge === 'dns'
                ? 'NPM creates a DNS record through your provider’s API.'
                : 'The domains must already point at this NPM server from the internet (port 80).'
            } This can take a few minutes.`
          : hasCert || !flags
            ? undefined
            : 'Choose a certificate, or request a new one, to enable the SSL options.'
      }>
      <PickerRow
        label="Certificate"
        value={certificateId}
        options={options}
        onChange={cert.field.onChange}
      />
      {isNew && <LetsEncryptFields control={control} serverId={serverId} session={session} />}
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

/** Picker choices: None, optionally "new Let's Encrypt", then existing certificates with days left. */
export function useCertificatePickerOptions(
  serverId: string,
  session: NpmSession,
  {
    allowNew,
    newLabel = "＋ New Let's Encrypt certificate",
    currentId,
    currentName,
  }: { allowNew: boolean; newLabel?: string; currentId: number; currentName?: string },
) {
  const certs = useCertificateOptions(serverId, session);
  const options: PickerOption<number>[] = [
    {
      value: 0,
      label: 'None',
      detail: 'This host will not use HTTPS',
      icon: { name: 'shield', tone: 'textSecondary' },
    },
    ...(allowNew
      ? [
          {
            value: NEW_CERTIFICATE,
            label: newLabel,
            detail: "with Let's Encrypt",
            icon: { name: 'shield', tone: 'success' } as const,
          },
        ]
      : []),
    ...(certs.data ?? []).map((c) => {
      const ms = parseNpmDate(c.expires_on);
      const days = ms !== null ? daysUntil(ms) : null;
      const suffix = days === null ? '' : days < 0 ? ' (expired)' : ` (${days}d left)`;
      const title = c.nice_name || c.domain_names.join(', ');
      const tone = days === null || days > 30 ? 'success' : days < 0 ? 'danger' : 'warning';
      return {
        value: c.id,
        label: `${title}${suffix}`,
        title,
        detail:
          ms === null
            ? providerLabel(c)
            : `${providerLabel(c)} — ${days! < 0 ? 'Expired' : 'Expires'}: ${formatNpmDateTime(c.expires_on)}`,
        icon: { name: 'shield', tone } as const,
      };
    }),
  ];
  // Keep the current selection visible even before the list has loaded.
  if (currentId > 0 && !options.some((o) => o.value === currentId)) {
    options.push({ value: currentId, label: currentName ?? `#${currentId}` });
  }
  return options;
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
