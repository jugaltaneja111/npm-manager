import { useState } from 'react';
import {
  ActionSheetIOS,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { useErrorAnchor } from './form-scroll';
import type { IconName } from './icon';

/** Grouped iOS-style section with an uppercase caption and an optional footer note. */
export function Section({
  title,
  footer,
  children,
}: {
  title?: string;
  footer?: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      {title && (
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
          {title.toUpperCase()}
        </Text>
      )}
      <View style={[styles.group, { backgroundColor: theme.backgroundElement }]}>{children}</View>
      {footer && <Text style={[styles.footer, { color: theme.textSecondary }]}>{footer}</Text>}
    </View>
  );
}

/** A labelled row inside a Section; `stacked` puts the input below the label (multiline fields). */
export function Field({
  label,
  error,
  stacked,
  children,
}: {
  label: string;
  error?: string;
  stacked?: boolean;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const anchor = useErrorAnchor(!!error);
  return (
    <View ref={anchor} style={[styles.field, { borderBottomColor: theme.backgroundSelected }]}>
      <View style={stacked ? styles.fieldStacked : styles.fieldRow}>
        <Text style={[styles.label, { color: stacked ? theme.textSecondary : theme.text }]}>
          {label}
        </Text>
        <View style={stacked ? undefined : styles.inputWrap}>{children}</View>
      </View>
      {error && <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>}
    </View>
  );
}

export function ToggleRow({
  label,
  value,
  onChange,
  disabled,
  hint,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.field, styles.toggleRow, { borderBottomColor: theme.backgroundSelected }]}>
      <View style={styles.inputWrap}>
        <Text style={[styles.label, { color: disabled ? theme.textSecondary : theme.text }]}>
          {label}
        </Text>
        {hint && <Text style={[styles.hint, { color: theme.textSecondary }]}>{hint}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityHint={hint}
      />
    </View>
  );
}

/** Small segmented control built from Pressables (no native module needed in Expo Go). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}) {
  const theme = useTheme();
  return (
    <View
      style={[styles.segmented, { backgroundColor: theme.backgroundSelected }]}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${accessibilityLabel}: ${o.label}`}
            style={[styles.segment, selected && { backgroundColor: theme.background }]}>
            <Text
              style={[
                styles.segmentText,
                { color: theme.text, fontWeight: selected ? '600' : '400' },
              ]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export type PickerOption<T> = {
  value: T;
  label: string;
  /** For SelectBox, which has room for more: a shorter name, a second line and an icon. */
  title?: string;
  detail?: string;
  icon?: { name: IconName; tone: 'success' | 'warning' | 'danger' | 'textSecondary' };
};

/**
 * Opens a list of choices: the native action sheet on iOS, our own list dialog elsewhere
 * (ActionSheetIOS doesn't exist on Android). Render `dialog` somewhere in the component.
 */
export function usePicker<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: PickerOption<T>[];
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label ?? '—';
  const show = () => {
    if (Platform.OS !== 'ios') return setOpen(true);
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: label,
        options: [...options.map((o) => o.label), 'Cancel'],
        cancelButtonIndex: options.length,
      },
      (i) => {
        if (i < options.length) onChange(options[i].value);
      },
    );
  };
  const dialog = open ? (
    <Modal transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
        <View style={[styles.sheet, { backgroundColor: theme.backgroundElement }]}>
          <Text style={[styles.sheetTitle, { color: theme.textSecondary }]}>{label}</Text>
          <ScrollView>
            {options.map((o) => (
              <Pressable
                key={String(o.value)}
                onPress={() => {
                  setOpen(false);
                  onChange(o.value);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: o.value === value }}
                style={[styles.option, { borderTopColor: theme.backgroundSelected }]}>
                <Text style={[styles.optionText, { color: theme.text }]}>{o.label}</Text>
                {o.value === value && <Text style={{ color: theme.tint }}>✓</Text>}
              </Pressable>
            ))}
          </ScrollView>
          <Pressable
            onPress={() => setOpen(false)}
            accessibilityRole="button"
            style={[styles.option, { borderTopColor: theme.backgroundSelected }]}>
            <Text style={[styles.optionText, { color: theme.tint, fontWeight: '600' }]}>
              Cancel
            </Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  ) : null;
  return { show, dialog, current };
}

/** Row showing the current choice; tapping opens the picker (see usePicker). */
export function PickerRow<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: PickerOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const { show, dialog, current } = usePicker({ label, value, options, onChange });
  return (
    <>
      <Pressable
        onPress={show}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current}`}
        accessibilityHint="Opens a list of choices"
        style={[styles.field, styles.toggleRow, { borderBottomColor: theme.backgroundSelected }]}>
        <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
        <Text
          style={[styles.pickerValue, { color: disabled ? theme.textSecondary : theme.tint }]}
          numberOfLines={1}>
          {current} ▾
        </Text>
      </Pressable>
      {dialog}
    </>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  variant = 'primary',
}: {
  label: string;
  /** May be async; the press doesn't wait for it (it can be waiting on a dialog). */
  onPress: () => void | Promise<unknown>;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'destructive';
}) {
  const theme = useTheme();
  const bg = variant === 'primary' ? theme.tint : theme.backgroundElement;
  const fg = variant === 'primary' ? '#fff' : variant === 'destructive' ? theme.danger : theme.tint;
  return (
    <Pressable
      onPress={() => void onPress()}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
      ]}>
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** Outlined box for multi-line inputs, so they read as "type here" rather than as text. */
export function useBoxedInput() {
  const theme = useTheme();
  return [
    styles.boxed,
    { borderColor: theme.inputBorder, backgroundColor: theme.background },
  ] as const;
}

export const formStyles = StyleSheet.create({
  input: { fontSize: 17, paddingVertical: Spacing.one },
  mono: { fontFamily: Fonts?.mono, fontSize: 14, minHeight: 120, textAlignVertical: 'top' },
  multiline: { minHeight: 70, textAlignVertical: 'top' },
});

const styles = StyleSheet.create({
  section: { gap: Spacing.one, marginTop: Spacing.two },
  sectionTitle: { fontSize: 13, marginLeft: Spacing.three },
  footer: { fontSize: 13, marginHorizontal: Spacing.three },
  group: { borderRadius: 12, overflow: 'hidden' },
  field: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  fieldStacked: { gap: Spacing.one },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 48 },
  label: { fontSize: 17, minWidth: 80 },
  hint: { fontSize: 13 },
  inputWrap: { flex: 1 },
  error: { fontSize: 13, marginTop: Spacing.one },
  segmented: { flexDirection: 'row', borderRadius: 9, padding: 2 },
  segment: { flex: 1, paddingVertical: 6, borderRadius: 7, alignItems: 'center' },
  segmentText: { fontSize: 14 },
  pickerValue: { flex: 1, fontSize: 17, textAlign: 'right' },
  boxed: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 8,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    marginTop: Spacing.one,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  sheet: { borderRadius: 14, maxHeight: '80%', overflow: 'hidden' },
  sheetTitle: { fontSize: 13, fontWeight: '600', padding: Spacing.three },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  optionText: { fontSize: 17, flexShrink: 1 },
  button: { borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  buttonText: { fontSize: 17, fontWeight: '600' },
});
