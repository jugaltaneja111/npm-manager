import {
  useController,
  useFormState,
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from 'react-hook-form';

import type { NpmSession } from '@/api/session';
import { useDnsProviders } from '@/hooks/use-certificates';
import { NEW_CERTIFICATE } from '@/lib/form-fields';

import { useCertificatePickerOptions } from './ssl-form-section';
import {
  BoundSwitch,
  BoxTextField,
  Disclosure,
  Note,
  SelectBox,
  SwitchGrid,
  SwitchItem,
} from './web-form';

/**
 * NPM's SSL tab: certificate dropdown (with "Request a new Certificate"), the four SSL switches in
 * a grid, the Let's Encrypt options when requesting, and an Advanced disclosure for `advanced`.
 * Works with any host form that has the SslFormValues fields.
 */
export function SslTab<T extends FieldValues>({
  control,
  serverId,
  session,
  currentCertificateName,
  advanced,
}: {
  control: Control<T, unknown, FieldValues>;
  serverId: string;
  session: NpmSession;
  currentCertificateName?: string;
  advanced?: React.ReactNode;
}) {
  const cert = useController({ control, name: 'certificate_id' as Path<T> });
  const hsts = useWatch({ control, name: 'hsts_enabled' as Path<T> }) as boolean | undefined;
  const certificateId = cert.field.value as number;
  const isNew = certificateId === NEW_CERTIFICATE;
  const hasCert = certificateId > 0 || isNew;
  const options = useCertificatePickerOptions(serverId, session, {
    allowNew: true,
    newLabel: 'Request a new Certificate',
    currentId: certificateId,
    currentName: currentCertificateName,
  });

  return (
    <>
      <SelectBox
        label="SSL Certificate"
        value={certificateId}
        options={options}
        onChange={cert.field.onChange}
        hint={hasCert ? undefined : 'Choose a certificate, or request a new one, to turn on SSL.'}
      />
      <SwitchGrid>
        <BoundSwitch
          control={control}
          name="ssl_forced"
          label="Force SSL"
          inline
          disabled={!hasCert}
        />
        <BoundSwitch
          control={control}
          name="http2_support"
          label="HTTP/2 Support"
          inline
          disabled={!hasCert}
        />
        <BoundSwitch
          control={control}
          name="hsts_enabled"
          label="HSTS Enabled"
          inline
          disabled={!hasCert}
        />
        <BoundSwitch
          control={control}
          name="hsts_subdomains"
          label="HSTS Sub-domains"
          inline
          disabled={!hasCert || !hsts}
        />
      </SwitchGrid>
      {isNew && <LetsEncryptOptions control={control} serverId={serverId} session={session} />}
      {advanced ? <Disclosure label="Advanced">{advanced}</Disclosure> : null}
    </>
  );
}

/** "Use DNS Challenge" switch, and for DNS: provider (pre-fills its template), credentials, wait. */
function LetsEncryptOptions<T extends FieldValues>({
  control,
  serverId,
  session,
}: {
  control: Control<T, unknown, FieldValues>;
  serverId: string;
  session: NpmSession;
}) {
  const providers = useDnsProviders(serverId, session);
  const challenge = useController({ control, name: 'le_challenge' as Path<T> });
  const provider = useController({ control, name: 'le_dns_provider' as Path<T> });
  const credentials = useController({ control, name: 'le_dns_credentials' as Path<T> });
  const dns = challenge.field.value === 'dns';
  const { errors } = useFormState({ control });
  const errorFor = (name: string) =>
    (errors as Record<string, { message?: string } | undefined>)[name]?.message;

  return (
    <>
      <SwitchItem
        label="Use DNS Challenge"
        value={dns}
        onChange={(on) => challenge.field.onChange(on ? 'dns' : 'http')}
        inline
      />
      {errorFor('le_challenge') ? (
        <Note tone="danger">{errorFor('le_challenge') ?? ''}</Note>
      ) : null}
      {dns && (
        <>
          <SelectBox
            label="DNS Provider"
            value={provider.field.value as string}
            options={[
              { value: '', label: 'Choose a provider…' },
              ...(providers.data ?? []).map((p) => ({ value: p.id, label: p.name })),
            ]}
            onChange={(id) => {
              provider.field.onChange(id);
              // Pre-fill the credentials template NPM ships for this provider.
              credentials.field.onChange(
                providers.data?.find((p) => p.id === id)?.credentials ?? '',
              );
            }}
            disabled={!providers.data}
            error={errorFor('le_dns_provider')}
          />
          <BoxTextField
            control={control}
            name="le_dns_credentials"
            label="Credentials File Content"
            error={errorFor('le_dns_credentials')}
            hint="Stored on the NPM server in plain text."
            mono
            multiline
            placeholder="Pick a provider to see the template"
          />
          <BoxTextField
            control={control}
            name="le_propagation"
            label="Propagation Seconds"
            error={errorFor('le_propagation')}
            hint="Leave empty to use the provider's default."
            keyboardType="number-pad"
            placeholder="e.g. 120"
          />
        </>
      )}
      <Note>
        {`The certificate is requested for this host's domains when you save, using your NPM account email. ${
          dns
            ? 'NPM creates a DNS record through your provider’s API.'
            : 'The domains must already point at this NPM server from the internet (port 80).'
        } This can take a few minutes.`}
      </Note>
    </>
  );
}
