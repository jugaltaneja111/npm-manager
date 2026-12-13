import { Children, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type TextInstance,
} from 'react-native';
import {
  Controller,
  useController,
  type Control,
  type FieldValues,
  type Path,
} from 'react-hook-form';

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { PickerOption } from './form-controls';
import { useErrorAnchor } from './form-scroll';
import { Icon, type IconName } from './icon';

/*
 * Form parts laid out like NPM's own web dialogs: a card with tabs, labels above outlined inputs,
 * dropdown boxes, switch rows and a Cancel / Save footer.
 */

/** The dialog body: a bordered card on the page background. */
export function FormCard({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: theme.inputBorder },
      ]}>
      {children}
    </View>
  );
}

export type FormTab<T extends string> = {
  value: T;
  /** Text tab; give `icon` instead for an icon-only tab (NPM's gear for Advanced). */
  label?: string;
  icon?: IconName;
  accessibilityLabel?: string;
  /** Marks the tab when a field on it failed validation. */
  hasError?: boolean;
};

/**
 * Folder-style tab strip: the selected tab is open at the bottom, the rest sit on the line.
 * Icon tabs go to the far right, like NPM's gear. Scrolls sideways if it doesn't fit.
 */
export function FormTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: FormTab<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  const line = { borderBottomColor: theme.inputBorder };
  const renderTab = (t: FormTab<T>) => {
    const selected = t.value === value;
    const color = t.hasError ? theme.danger : selected ? theme.text : theme.textSecondary;
    return (
      <Pressable
        key={t.value}
        onPress={() => onChange(t.value)}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        accessibilityLabel={
          (t.accessibilityLabel ?? t.label ?? t.value) + (t.hasError ? ', has errors' : '')
        }
        style={[
          styles.tab,
          selected ? { borderColor: theme.inputBorder, borderBottomColor: 'transparent' } : line,
        ]}>
        {t.icon ? (
          <Icon name={t.icon} size={20} color={color} />
        ) : (
          <Text style={[styles.tabText, { color }]}>{t.label}</Text>
        )}
      </Pressable>
    );
  };
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.tabBar}
      contentContainerStyle={styles.tabRow}
      accessibilityRole="tablist">
      <View style={[styles.tabGap, line]} />
      {tabs.filter((t) => !t.icon).map(renderTab)}
      <View style={[styles.tabFill, line]} />
      {tabs.filter((t) => t.icon).map(renderTab)}
      <View style={[styles.tabGap, line]} />
    </ScrollView>
  );
}

/** Label above its input, with an optional hint and error below. */
export function BoxField({
  label,
  error,
  hint,
  children,
}: {
  label?: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const anchor = useErrorAnchor(!!error);
  return (
    <View ref={anchor} style={styles.field}>
      {label ? <Text style={[styles.label, { color: theme.text }]}>{label}</Text> : null}
      {children}
      {hint && !error ? (
        <Text style={[styles.hint, { color: theme.textSecondary }]}>{hint}</Text>
      ) : null}
      {error ? <Text style={[styles.error, { color: theme.danger }]}>{error}</Text> : null}
    </View>
  );
}

/** Outlined, slightly recessed text input. `prefix` adds a label box on its left ("Location"). */
export function BoxInput({
  mono,
  prefix,
  invalid,
  style,
  ...props
}: TextInputProps & { mono?: boolean; prefix?: string; invalid?: boolean }) {
  const theme = useTheme();
  const borderColor = invalid ? theme.danger : theme.inputBorder;
  const input = (
    <TextInput
      placeholderTextColor={theme.placeholder}
      autoCapitalize="none"
      autoCorrect={false}
      {...props}
      style={[
        styles.input,
        props.multiline && styles.multiline,
        mono && styles.mono,
        { color: theme.text },
        prefix
          ? styles.inputAfterPrefix
          : { borderColor, backgroundColor: theme.background, ...styles.inputBorder },
        style,
      ]}
    />
  );
  if (!prefix) return input;
  return (
    <View
      style={[
        styles.inputGroup,
        styles.inputBorder,
        { borderColor, backgroundColor: theme.background },
      ]}>
      <Text
        style={[
          styles.prefix,
          { color: theme.textSecondary, borderRightColor: theme.inputBorder },
        ]}>
        {prefix}
      </Text>
      {input}
    </View>
  );
}

/** BoxField + BoxInput bound to a form field. */
export function BoxTextField<T extends FieldValues>({
  control,
  name,
  label,
  error,
  hint,
  ...inputProps
}: {
  control: Control<T, unknown, FieldValues>;
  name: string;
  label?: string;
  error?: string;
  hint?: string;
} & React.ComponentProps<typeof BoxInput>) {
  return (
    <BoxField label={label} error={error} hint={hint}>
      <Controller
        control={control}
        name={name as Path<T>}
        render={({ field }) => (
          <BoxInput
            accessibilityLabel={label}
            invalid={!!error}
            {...inputProps}
            value={String(field.value ?? '')}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
    </BoxField>
  );
}

/**
 * Dropdown like NPM's: tapping the box opens the choices right below it, tapping it again closes them.
 * The list is part of the form rather than a floating layer, so it needs no screen coordinates (unreliable
 * inside an iPad sheet) and scrolls with the form.
 */
export function SelectBox<V extends string | number>({
  label,
  accessibilityLabel = label,
  value,
  options,
  onChange,
  disabled,
  error,
  hint,
}: {
  label: string;
  accessibilityLabel?: string;
  value: V;
  options: PickerOption<V>[];
  onChange: (value: V) => void;
  disabled?: boolean;
  error?: string;
  hint?: string;
}) {
  const theme = useTheme();
  const [opened, setOpened] = useState(false);
  const open = opened && !disabled;
  const selected = options.find((o) => o.value === value);
  const current = selected ? (selected.title ?? selected.label) : '—';
  return (
    <BoxField label={label} error={error} hint={hint}>
      <Pressable
        onPress={() => {
          Keyboard.dismiss();
          setOpened(!open);
        }}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}: ${current}`}
        accessibilityHint={open ? 'Closes the list of choices' : 'Opens a list of choices below'}
        accessibilityState={{ disabled, expanded: open }}
        style={({ pressed }) => [
          styles.select,
          styles.inputBorder,
          {
            borderColor: error ? theme.danger : open ? theme.tint : theme.inputBorder,
            backgroundColor: theme.background,
            opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
          },
        ]}>
        <Text style={[styles.selectText, { color: theme.text }]} numberOfLines={1}>
          {current}
        </Text>
        <View style={[styles.selectDivider, { backgroundColor: theme.inputBorder }]} />
        <View style={styles.chevron}>
          <Icon name="chevronDown" size={16} color={theme.textSecondary} />
        </View>
      </Pressable>
      {open ? (
        <ScrollView
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          accessibilityRole="radiogroup"
          accessibilityLabel={accessibilityLabel}
          style={[
            styles.choices,
            styles.inputBorder,
            { borderColor: theme.inputBorder, backgroundColor: theme.background },
          ]}>
          {options.map((o) => {
            const title = o.title ?? o.label;
            const isSelected = o.value === value;
            return (
              <Pressable
                key={String(o.value)}
                onPress={() => {
                  setOpened(false);
                  onChange(o.value);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={o.detail ? `${title}, ${o.detail}` : title}
                style={({ pressed }) => [
                  styles.choice,
                  (isSelected || pressed) && { backgroundColor: theme.backgroundSelected },
                ]}>
                {o.icon ? <Icon name={o.icon.name} size={18} color={theme[o.icon.tone]} /> : null}
                <View style={styles.choiceText}>
                  <Text
                    style={[
                      styles.choiceTitle,
                      o.detail ? styles.choiceTitleStrong : null,
                      { color: theme.text },
                    ]}>
                    {title}
                  </Text>
                  {o.detail ? (
                    <Text style={[styles.choiceDetail, { color: theme.textSecondary }]}>
                      {o.detail}
                    </Text>
                  ) : null}
                </View>
                {isSelected ? <Icon name="check" size={16} color={theme.tint} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </BoxField>
  );
}

/**
 * Switch with its label. `inline` puts the switch first (NPM's two-column SSL grid);
 * otherwise label left, switch right, with a divider (the Options list).
 */
export function SwitchItem({
  label,
  value,
  onChange,
  disabled,
  hint,
  inline,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  hint?: string;
  inline?: boolean;
}) {
  const theme = useTheme();
  const text = (
    <View style={styles.switchText}>
      <Text style={[styles.switchLabel, { color: disabled ? theme.textSecondary : theme.text }]}>
        {label}
      </Text>
      {hint ? <Text style={[styles.hint, { color: theme.textSecondary }]}>{hint}</Text> : null}
    </View>
  );
  const control = (
    <Switch
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityHint={hint}
    />
  );
  return inline ? (
    <View style={[styles.switchInline, disabled && styles.dimmed]}>
      {control}
      {text}
    </View>
  ) : (
    <View style={[styles.switchRow, { borderBottomColor: theme.inputBorder }]}>
      {text}
      {control}
    </View>
  );
}

/** SwitchItem bound to a boolean form field; reads "off" while disabled. */
export function BoundSwitch<T extends FieldValues>({
  control,
  name,
  ...props
}: {
  control: Control<T, unknown, FieldValues>;
  name: string;
} & Omit<React.ComponentProps<typeof SwitchItem>, 'value' | 'onChange'>) {
  const { field } = useController({ control, name: name as Path<T> });
  return (
    <SwitchItem {...props} value={!props.disabled && !!field.value} onChange={field.onChange} />
  );
}

/** Two switches per row, wrapping on narrow screens. */
export function SwitchGrid({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.grid}>
      {Children.map(children, (child) => (
        <View style={styles.gridCell}>{child}</View>
      ))}
    </View>
  );
}

export function SubHeading({ children }: { children: string }) {
  const theme = useTheme();
  return <Text style={[styles.subHeading, { color: theme.text }]}>{children}</Text>;
}

export function Note({ children, tone }: { children: string; tone?: 'danger' }) {
  const theme = useTheme();
  const anchor = useErrorAnchor<TextInstance>(tone === 'danger');
  return (
    <Text ref={anchor} style={[styles.hint, { color: tone ? theme.danger : theme.textSecondary }]}>
      {children}
    </Text>
  );
}

/** "▶ Advanced" row that reveals its children. */
export function Disclosure({
  label,
  initiallyOpen = false,
  children,
}: {
  label: string;
  initiallyOpen?: boolean;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View style={styles.field}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={label}
        hitSlop={8}
        style={styles.disclosure}>
        <Text style={[styles.disclosureArrow, { color: theme.text }]}>{open ? '▼' : '▶'}</Text>
        <Text style={[styles.switchLabel, { color: theme.text }]}>{label}</Text>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

export function OutlineButton({
  label,
  onPress,
  small,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  small?: boolean;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        styles.inputBorder,
        { borderColor: theme.inputBorder, opacity: pressed ? 0.6 : 1 },
      ]}>
      <Text style={[styles.buttonText, small && styles.buttonTextSmall, { color: theme.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Cancel / Save row at the bottom of the card; the save handler isn't awaited by the press. */
export function FormFooter({
  onCancel,
  onSave,
  saving,
}: {
  onCancel?: () => void;
  onSave: () => void | Promise<unknown>;
  saving: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.footer, { borderTopColor: theme.inputBorder }]}>
      {onCancel ? <OutlineButton label="Cancel" onPress={onCancel} /> : <View />}
      <Pressable
        onPress={() => void onSave()}
        disabled={saving}
        accessibilityRole="button"
        accessibilityState={{ disabled: saving, busy: saving }}
        style={({ pressed }) => [
          styles.button,
          styles.save,
          { backgroundColor: theme.success, opacity: saving ? 0.6 : pressed ? 0.75 : 1 },
        ]}>
        {saving ? <ActivityIndicator color="#fff" /> : null}
        <Text style={[styles.buttonText, styles.saveText]}>{saving ? 'Saving…' : 'Save'}</Text>
      </Pressable>
    </View>
  );
}

const RADIUS = 8;

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth * 2,
    overflow: 'hidden',
  },
  tabBar: { flexGrow: 0, paddingTop: Spacing.three },
  tabRow: { flexGrow: 1, alignItems: 'stretch' },
  tab: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderWidth: 1,
    borderColor: 'transparent',
    borderTopLeftRadius: RADIUS,
    borderTopRightRadius: RADIUS,
    minHeight: 46,
    justifyContent: 'center',
  },
  tabGap: { width: Spacing.two, borderBottomWidth: 1 },
  tabFill: { flexGrow: 1, minWidth: Spacing.two, borderBottomWidth: 1 },
  tabText: { fontSize: 16 },
  field: { gap: Spacing.two },
  label: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 13, lineHeight: 18 },
  error: { fontSize: 13 },
  inputBorder: { borderWidth: 1, borderRadius: RADIUS },
  input: {
    fontSize: 17,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
  },
  multiline: { minHeight: 76, textAlignVertical: 'top', paddingTop: 12 },
  mono: { fontFamily: Fonts?.mono, fontSize: 14, minHeight: 140, textAlignVertical: 'top' },
  inputGroup: { flexDirection: 'row', alignItems: 'stretch', overflow: 'hidden' },
  prefix: {
    fontSize: 16,
    paddingHorizontal: 14,
    textAlignVertical: 'center',
    alignSelf: 'center',
    borderRightWidth: 1,
    paddingVertical: 14,
  },
  inputAfterPrefix: { flex: 1 },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingLeft: 14,
  },
  selectText: { flex: 1, fontSize: 17 },
  selectDivider: { width: 1, alignSelf: 'stretch', marginVertical: 10 },
  chevron: { width: 44, alignItems: 'center' },
  // Long lists (DNS providers) scroll inside this height.
  choices: { maxHeight: 340, flexGrow: 0 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  choiceText: { flex: 1, gap: 2 },
  choiceTitle: { fontSize: 16 },
  choiceTitleStrong: { fontWeight: '600' },
  choiceDetail: { fontSize: 14 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  switchInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  switchText: { flex: 1, gap: 2 },
  switchLabel: { fontSize: 16 },
  dimmed: { opacity: 0.6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.two },
  gridCell: { width: '50%', paddingRight: Spacing.two },
  subHeading: { fontSize: 17, fontWeight: '700', marginTop: Spacing.two },
  disclosure: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 36 },
  disclosureArrow: { fontSize: 13, width: 16 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    minHeight: 48,
    borderRadius: RADIUS,
  },
  buttonSmall: { paddingHorizontal: Spacing.three, minHeight: 38, alignSelf: 'flex-start' },
  buttonText: { fontSize: 17, fontWeight: '500' },
  buttonTextSmall: { fontSize: 15 },
  save: { minWidth: 110 },
  saveText: { color: '#fff', fontWeight: '600' },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth * 2,
  },
});
