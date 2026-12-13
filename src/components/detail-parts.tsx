import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { daysUntil, parseNpmDate } from '@/lib/dates';
import { hostStatus } from '@/lib/host-status';

import { Badge } from './badge';
import { Button, Section } from './form-controls';

/** Scrollable detail page with a heading block and Edit/Delete buttons at the bottom. */
export function DetailPage({
  titles,
  subtitle,
  children,
  onEdit,
  onDelete,
  onLogs,
  deleteLabel,
  extraButtons,
}: {
  titles: string[];
  subtitle?: string;
  children: React.ReactNode;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Opens the host's access / error log (NPM 2.16+). */
  onLogs?: () => void;
  deleteLabel?: string;
  extraButtons?: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}>
      <View style={styles.header}>
        {titles.map((t) => (
          <Text key={t} style={[styles.title, { color: theme.text }]} selectable>
            {t}
          </Text>
        ))}
        {subtitle && (
          <Text style={[styles.muted, { color: theme.textSecondary }]} selectable>
            {subtitle}
          </Text>
        )}
      </View>
      {children}
      <View style={styles.buttons}>
        {extraButtons}
        {onEdit && <Button label="Edit" onPress={onEdit} />}
        {onLogs && <Button label="View logs" onPress={onLogs} variant="secondary" />}
        {onDelete && (
          <Button label={deleteLabel ?? 'Delete'} onPress={onDelete} variant="destructive" />
        )}
      </View>
    </ScrollView>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: theme.backgroundSelected }]}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <View style={styles.rowValue}>{children}</View>
    </View>
  );
}

export function Value({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <Text style={[styles.value, { color: theme.textSecondary }]} numberOfLines={2} selectable>
      {children}
    </Text>
  );
}

export function Flag({ label, on }: { label: string; on: boolean }) {
  const theme = useTheme();
  return (
    <Row label={label}>
      <Text
        style={[styles.value, { color: on ? theme.success : theme.textSecondary }]}
        accessibilityLabel={`${label}: ${on ? 'on' : 'off'}`}>
        {on ? 'On' : 'Off'}
      </Text>
    </Row>
  );
}

export function ExpiryBadge({ expiresOn }: { expiresOn: string | null | undefined }) {
  const ms = parseNpmDate(expiresOn);
  if (ms === null) return <Badge label="Unknown" />;
  const days = daysUntil(ms);
  return (
    <Badge
      tone={days < 0 ? 'danger' : days <= 30 ? 'warning' : 'success'}
      label={days < 0 ? 'Expired' : days === 0 ? 'Expires today' : `in ${days} days`}
    />
  );
}

type Toggleable = {
  enabled: boolean;
  meta?: { nginx_online?: boolean; nginx_err?: string | null };
};

/** Enabled switch + status badge, and nginx's error when the host's config failed to load. */
export function StatusSection({
  item,
  onToggle,
}: {
  item: Toggleable;
  onToggle: (enabled: boolean) => void;
}) {
  const theme = useTheme();
  const status = hostStatus(item);
  return (
    <>
      <Section>
        <Row label="Enabled">
          <Switch value={item.enabled} onValueChange={onToggle} accessibilityLabel="Enabled" />
        </Row>
        <Row label="Status">
          {status === 'disabled' ? (
            <Badge label="Disabled" />
          ) : status === 'offline' ? (
            <Badge label="Offline" tone="danger" />
          ) : (
            <Badge label="Online" tone="success" />
          )}
        </Row>
      </Section>
      {status === 'offline' && item.meta?.nginx_err && (
        <Text style={[styles.error, { color: theme.danger }]} selectable>
          {item.meta.nginx_err}
        </Text>
      )}
    </>
  );
}

type SslLike = {
  certificate_id: number;
  certificate?: { nice_name: string; expires_on?: string | null } | null;
  ssl_forced?: boolean;
  http2_support?: boolean;
  hsts_enabled?: boolean;
  hsts_subdomains?: boolean;
};

/** Certificate name/expiry and, for web hosts, the SSL flags. */
export function SslSection({ item, flags = true }: { item: SslLike; flags?: boolean }) {
  const hasCert = item.certificate_id > 0;
  return (
    <Section title="SSL">
      <Row label="Certificate">
        <Value>
          {item.certificate?.nice_name ?? (hasCert ? `#${item.certificate_id}` : 'None')}
        </Value>
      </Row>
      {item.certificate && (
        <Row label="Expires">
          <ExpiryBadge expiresOn={item.certificate.expires_on} />
        </Row>
      )}
      {hasCert && flags && (
        <>
          <Flag label="Force SSL" on={!!item.ssl_forced} />
          <Flag label="HTTP/2" on={!!item.http2_support} />
          <Flag label="HSTS" on={!!item.hsts_enabled} />
          <Flag label="HSTS subdomains" on={!!item.hsts_subdomains} />
        </>
      )}
    </Section>
  );
}

export function CodeSection({ title, code }: { title: string; code: string }) {
  const theme = useTheme();
  if (!code.trim()) return null;
  return (
    <Section title={title}>
      <Text style={[styles.code, { color: theme.text }]} selectable>
        {code}
      </Text>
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
  },
  header: { gap: 2 },
  title: { fontSize: 22, fontWeight: '700' },
  muted: { fontSize: 15 },
  error: { fontSize: 13, fontFamily: Fonts?.mono, marginHorizontal: Spacing.three },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    minHeight: 44,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.three,
  },
  // In a narrow pane the label wraps first, so short values ("Off") stay whole.
  label: { fontSize: 17, flexShrink: 1 },
  rowValue: { flexShrink: 0, maxWidth: '65%', alignItems: 'flex-end' },
  value: { fontSize: 17, textAlign: 'right' },
  code: { fontFamily: Fonts?.mono, fontSize: 13, padding: Spacing.three },
  buttons: { gap: Spacing.three, marginTop: Spacing.four },
});
