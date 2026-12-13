import {
  useController,
  useFormState,
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from 'react-hook-form';
import { StyleSheet, Text, type TextInstance } from 'react-native';

import type { NpmSession } from '@/api/session';
import { Spacing } from '@/constants/theme';
import { useDnsProviders } from '@/hooks/use-certificates';
import { useTheme } from '@/hooks/use-theme';

import { Field, PickerRow, Segmented } from './form-controls';
import { useErrorAnchor } from './form-scroll';
import { TextField } from './form-shell';

const CHALLENGES = [
  { value: 'http', label: 'HTTP' },
  { value: 'dns', label: 'DNS' },
];

export type LetsEncryptFieldNames = {
  challenge: string;
  provider: string;
  credentials: string;
  propagation: string;
};

/** Host forms keep these inside the SSL section with an `le_` prefix. */
const HOST_FORM_NAMES: LetsEncryptFieldNames = {
  challenge: 'le_challenge',
  provider: 'le_dns_provider',
  credentials: 'le_dns_credentials',
  propagation: 'le_propagation',
};

/**
 * Challenge method, and for DNS: provider (pre-fills NPM's credentials template), credentials and
 * propagation time. Used in the Certificates "request" screen and inline in host forms.
 */
export function LetsEncryptFields<T extends FieldValues>({
  control,
  serverId,
  session,
  names = HOST_FORM_NAMES,
}: {
  control: Control<T, unknown, FieldValues>;
  serverId: string;
  session: NpmSession;
  names?: LetsEncryptFieldNames;
}) {
  const theme = useTheme();
  const providers = useDnsProviders(serverId, session);
  const challenge = useController({ control, name: names.challenge as Path<T> });
  const provider = useController({ control, name: names.provider as Path<T> });
  const credentials = useController({ control, name: names.credentials as Path<T> });
  const dns = useWatch({ control, name: names.challenge as Path<T> }) === 'dns';
  const { errors } = useFormState({ control });
  const errorFor = (name: string) =>
    (errors as Record<string, { message?: string } | undefined>)[name]?.message;

  const providerError = errorFor(names.provider);
  const providerAnchor = useErrorAnchor<TextInstance>(!!providerError);

  const providerOptions = [
    { value: '', label: 'Choose…' },
    ...(providers.data ?? []).map((p) => ({ value: p.id, label: p.name })),
  ];

  return (
    <>
      <Field label="Challenge" error={errorFor(names.challenge)}>
        <Segmented
          options={CHALLENGES}
          value={challenge.field.value as string}
          onChange={challenge.field.onChange}
          accessibilityLabel="Challenge"
        />
      </Field>
      {dns && (
        <>
          <PickerRow
            label="DNS provider"
            value={provider.field.value as string}
            options={providerOptions}
            onChange={(id) => {
              provider.field.onChange(id);
              // Pre-fill the credentials template NPM ships for this provider.
              credentials.field.onChange(
                providers.data?.find((p) => p.id === id)?.credentials ?? '',
              );
            }}
            disabled={!providers.data}
          />
          {providerError && (
            <Text ref={providerAnchor} style={[styles.error, { color: theme.danger }]}>
              {providerError}
            </Text>
          )}
          <TextField
            control={control}
            name={names.credentials}
            label="Credentials"
            error={errorFor(names.credentials)}
            stacked
            mono
            multiline
            placeholder="Pick a provider to see the template"
          />
          <TextField
            control={control}
            name={names.propagation}
            label="Propagation (s)"
            error={errorFor(names.propagation)}
            keyboardType="number-pad"
            placeholder="provider default"
          />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  error: { fontSize: 13, paddingHorizontal: Spacing.three, paddingBottom: Spacing.two },
});
