import { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';

import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUnsavedChangesWarning } from '@/hooks/use-unsaved-changes';

import { ErrorView } from './error-view';
import { FormScrollView, useSubmitAttempt } from './form-scroll';
import { Button, Field, formStyles, Section, useBoxedInput } from './form-controls';

export const CERTIFICATE_BUSY_TEXT =
  'Requesting the Let’s Encrypt certificate… certbot runs on the server and can take a few minutes. Keep the app open.';

/**
 * Scrollable form with NPM's error (if saving failed) and the submit button.
 * `onSubmit` should be RHF's handleSubmit(...) result; failures keep the form open and scroll to
 * the first field with an error.
 */
export function FormShell({
  children,
  submitLabel,
  onSubmit,
  submitting,
  error,
  busyText,
  dirty = false,
}: {
  children: React.ReactNode;
  submitLabel: string;
  onSubmit: () => Promise<void>;
  submitting: boolean;
  error: unknown;
  /** Shown with a spinner while submitting (e.g. a certificate request that takes minutes). */
  busyText?: string;
  /** Warn before leaving when the form has unsaved edits. */
  dirty?: boolean;
}) {
  const theme = useTheme();
  const { attempt, attempted } = useSubmitAttempt();
  useUnsavedChangesWarning(dirty && !submitting);
  return (
    <FormScrollView
      attempt={attempt}
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}>
      {children}
      {error ? <ErrorView error={error} /> : null}
      {submitting && busyText ? (
        <View style={styles.busy} accessibilityLiveRegion="polite">
          <ActivityIndicator />
          <Text style={[styles.busyText, { color: theme.textSecondary }]}>{busyText}</Text>
        </View>
      ) : null}
      <View style={styles.buttons}>
        <Button
          label={submitting ? 'Saving…' : submitLabel}
          onPress={attempted(onSubmit)}
          disabled={submitting}
        />
      </View>
    </FormScrollView>
  );
}

/** Runs `save`, remembering its error for FormShell; resolves true on success. */
export function useSubmitState() {
  const [error, setError] = useState<unknown>(null);
  const run = async (save: () => Promise<unknown>) => {
    setError(null);
    try {
      await save();
      return true;
    } catch (err) {
      setError(err);
      return false;
    }
  };
  return { error, run };
}

/** A labelled text input bound to a form field. */
export function TextField<T extends FieldValues>({
  control,
  name,
  label,
  error,
  stacked,
  mono,
  ...inputProps
}: {
  control: Control<T, unknown, FieldValues>;
  name: string;
  label: string;
  error?: string;
  stacked?: boolean;
  mono?: boolean;
} & Partial<TextInputProps>) {
  const theme = useTheme();
  const boxed = useBoxedInput();
  return (
    <Field label={label} error={error} stacked={stacked}>
      <Controller
        control={control}
        name={name as Path<T>}
        render={({ field }) => (
          <TextInput
            ref={field.ref}
            placeholderTextColor={theme.placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel={label}
            {...inputProps}
            style={[
              formStyles.input,
              inputProps.multiline && formStyles.multiline,
              mono && formStyles.mono,
              stacked && boxed,
              { color: theme.text },
            ]}
            value={String(field.value ?? '')}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
    </Field>
  );
}

/** Advanced nginx config section used by every web host form. */
export function AdvancedSection<T extends FieldValues>({
  control,
}: {
  control: Control<T, unknown, FieldValues>;
}) {
  return (
    <Section
      title="Advanced"
      footer="Custom nginx directives added to this host's server block. A mistake here can take the host offline.">
      <TextField
        control={control}
        name="advanced_config"
        label="Advanced nginx configuration"
        stacked
        mono
        multiline
        placeholder="# nginx directives"
      />
    </Section>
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
  buttons: { gap: Spacing.three, marginTop: Spacing.three },
  busy: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center', padding: Spacing.three },
  busyText: { flex: 1, fontSize: 14 },
});
