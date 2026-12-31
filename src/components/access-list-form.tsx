import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { AccessList } from '@/api/schemas';
import type { NpmSession } from '@/api/session';
import { Spacing } from '@/constants/theme';
import { useSaveAccessList } from '@/hooks/use-access-lists';
import { useTheme } from '@/hooks/use-theme';
import {
  accessListDefaults,
  accessListFormSchema,
  accessListPayload,
  type AccessListFormInput,
  type AccessListFormOutput,
} from '@/lib/access-list-form';

import { Field, Section, Segmented } from './form-controls';
import { FormShell, TextField, useSubmitState } from './form-shell';
import { Bool } from './ssl-form-section';

const DIRECTIVES = [
  { value: 'allow' as const, label: 'Allow' },
  { value: 'deny' as const, label: 'Deny' },
];

export function AccessListForm({
  serverId,
  session,
  list,
  onDone,
}: {
  serverId: string;
  session: NpmSession;
  list?: AccessList;
  onDone: () => void;
}) {
  const theme = useTheme();
  const save = useSaveAccessList(serverId, session);
  const submitState = useSubmitState();
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty, isSubmitSuccessful },
  } = useForm<AccessListFormInput, unknown, AccessListFormOutput>({
    resolver: zodResolver(accessListFormSchema),
    defaultValues: accessListDefaults(list),
  });
  const items = useFieldArray({ control, name: 'items' });
  const clients = useFieldArray({ control, name: 'clients' });
  const itemValues = useWatch({ control, name: 'items' });

  const submit = handleSubmit(async (v) => {
    if (await submitState.run(() => save.mutateAsync({ id: list?.id, body: accessListPayload(v) })))
      onDone();
  });

  return (
    <FormShell
      submitLabel={list ? 'Save changes' : 'Create access list'}
      onSubmit={submit}
      submitting={isSubmitting}
      dirty={isDirty && !isSubmitSuccessful}
      error={submitState.error}>
      <Section title="Details">
        <TextField
          control={control}
          name="name"
          label="Name"
          error={errors.name?.message}
          autoCapitalize="words"
          placeholder="Home LAN"
        />
        <Bool
          control={control}
          name="satisfy_any"
          label="Satisfy any"
          hint="Login OR allowed address is enough"
        />
        <Bool
          control={control}
          name="pass_auth"
          label="Pass auth to host"
          hint="Forward the Authorization header upstream"
        />
      </Section>

      <Section
        title={`Users · ${items.fields.length}`}
        footer="HTTP basic auth logins. Leave an existing user's password empty to keep it.">
        {items.fields.map((f, i) => (
          <View key={f.id} style={[styles.group, { borderBottomColor: theme.backgroundSelected }]}>
            <RemoveRow label={`User ${i + 1}`} onRemove={() => items.remove(i)} />
            <TextField
              control={control}
              name={`items.${i}.username`}
              label="Username"
              error={errors.items?.[i]?.username?.message}
            />
            <TextField
              control={control}
              name={`items.${i}.password`}
              label="Password"
              error={errors.items?.[i]?.password?.message}
              secureTextEntry
              placeholder={itemValues?.[i]?.existing ? 'unchanged' : 'required'}
            />
          </View>
        ))}
        <AddRow
          label="+ Add user"
          onPress={() => items.append({ username: '', password: '', existing: false })}
        />
      </Section>

      <Section
        title={`Access · ${clients.fields.length}`}
        footer='Allow or deny by IP or CIDR, e.g. 192.168.0.0/24. Use "all" for everyone. Rules apply in order.'>
        {clients.fields.map((f, i) => (
          <View key={f.id} style={[styles.group, { borderBottomColor: theme.backgroundSelected }]}>
            <RemoveRow label={`Rule ${i + 1}`} onRemove={() => clients.remove(i)} />
            <Field label="Action">
              <Controller
                control={control}
                name={`clients.${i}.directive`}
                render={({ field }) => (
                  <Segmented
                    options={DIRECTIVES}
                    value={field.value}
                    onChange={field.onChange}
                    accessibilityLabel={`Rule ${i + 1} action`}
                  />
                )}
              />
            </Field>
            <TextField
              control={control}
              name={`clients.${i}.address`}
              label="Address"
              error={errors.clients?.[i]?.address?.message}
              keyboardType="numbers-and-punctuation"
              placeholder="192.168.0.0/24"
            />
          </View>
        ))}
        <AddRow
          label="+ Add rule"
          onPress={() => clients.append({ directive: 'allow', address: '' })}
        />
      </Section>
    </FormShell>
  );
}

function RemoveRow({ label, onRemove }: { label: string; onRemove: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.removeRow}>
      <Text style={[styles.groupTitle, { color: theme.textSecondary }]}>{label.toUpperCase()}</Text>
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${label}`}
        hitSlop={8}>
        <Text style={{ color: theme.danger, fontWeight: '600' }}>Remove</Text>
      </Pressable>
    </View>
  );
}

function AddRow({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.add}>
      <Text style={{ color: theme.tint, fontSize: 17 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: Spacing.one },
  removeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
  },
  groupTitle: { fontSize: 13, fontWeight: '600' },
  add: { padding: Spacing.three },
});
