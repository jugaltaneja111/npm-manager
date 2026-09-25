import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import type { ProxyHost } from '@/api/schemas';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { daysUntil, parseNpmDate } from '@/lib/dates';

import { Badge } from './badge';
import { Button, Section } from './form-controls';
import { hostTarget } from './proxy-host-row';

export function ProxyHostDetail({
  host,
  onToggle,
  onEdit,
  onDelete,
}: {
  host: ProxyHost;
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const theme = useTheme();
  const offline = host.enabled && host.meta?.nginx_online === false;
  const certExpiry = parseNpmDate(host.certificate?.expires_on);
  const certDays = certExpiry !== null ? daysUntil(certExpiry) : null;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}>
      <View style={styles.header}>
        {host.domain_names.map((d) => (
          <Text key={d} style={[styles.domain, { color: theme.text }]} selectable>
            {d}
          </Text>
        ))}
        <Text style={[styles.muted, { color: theme.textSecondary }]} selectable>
          → {hostTarget(host)}
        </Text>
      </View>

      <Section>
        <Row label="Enabled">
          <Switch value={host.enabled} onValueChange={onToggle} accessibilityLabel="Enabled" />
        </Row>
        <Row label="Status">
          {!host.enabled ? (
            <Badge label="Disabled" />
          ) : offline ? (
            <Badge label="Offline" tone="danger" />
          ) : (
            <Badge label="Online" tone="success" />
          )}
        </Row>
      </Section>
      {offline && host.meta?.nginx_err && (
        <Text style={[styles.error, { color: theme.danger }]} selectable>
          {host.meta.nginx_err}
        </Text>
      )}

      <Section title="Options">
        <Flag label="Cache assets" on={host.caching_enabled} />
        <Flag label="Block common exploits" on={host.block_exploits} />
        <Flag label="Websockets support" on={host.allow_websocket_upgrade} />
        <Row label="Access list">
          <Text style={[styles.value, { color: theme.textSecondary }]}>
            {host.access_list?.name ?? 'Publicly accessible'}
          </Text>
        </Row>
      </Section>

      <Section title="SSL">
        <Row label="Certificate">
          <Text style={[styles.value, { color: theme.textSecondary }]} numberOfLines={1}>
            {host.certificate?.nice_name ??
              (host.certificate_id ? `#${host.certificate_id}` : 'None')}
          </Text>
        </Row>
        {certDays !== null && (
          <Row label="Expires">
            <Badge
              tone={certDays < 0 ? 'danger' : certDays <= 30 ? 'warning' : 'success'}
              label={certDays < 0 ? 'Expired' : `in ${certDays} days`}
            />
          </Row>
        )}
        {host.certificate_id > 0 && (
          <>
            <Flag label="Force SSL" on={host.ssl_forced} />
            <Flag label="HTTP/2" on={host.http2_support} />
            <Flag label="HSTS" on={host.hsts_enabled} />
            <Flag label="HSTS subdomains" on={host.hsts_subdomains} />
          </>
        )}
        <Flag label="Trust upstream forwarded proto" on={host.trust_forwarded_proto ?? false} />
      </Section>

      {host.locations.length > 0 && (
        <Section title={`Custom locations · ${host.locations.length}`}>
          {host.locations.map((l, i) => (
            <Row key={`${l.path}-${i}`} label={l.path}>
              <Text style={[styles.value, { color: theme.textSecondary }]} numberOfLines={1}>
                {l.forward_scheme}://{l.forward_host}:{l.forward_port}
                {l.forward_path ?? ''}
              </Text>
            </Row>
          ))}
        </Section>
      )}

      {host.advanced_config.trim() !== '' && (
        <Section title="Advanced config">
          <Text style={[styles.code, { color: theme.text }]} selectable>
            {host.advanced_config}
          </Text>
        </Section>
      )}

      <View style={styles.buttons}>
        <Button label="Edit" onPress={onEdit} />
        <Button label="Delete proxy host" onPress={onDelete} variant="destructive" />
      </View>
    </ScrollView>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: theme.backgroundSelected }]}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <View style={styles.rowValue}>{children}</View>
    </View>
  );
}

function Flag({ label, on }: { label: string; on: boolean }) {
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

const styles = StyleSheet.create({
  container: {
    padding: Spacing.three,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  header: { gap: 2 },
  domain: { fontSize: 22, fontWeight: '700' },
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
  label: { fontSize: 17 },
  rowValue: { flexShrink: 1, alignItems: 'flex-end' },
  value: { fontSize: 17 },
  code: { fontFamily: Fonts?.mono, fontSize: 13, padding: Spacing.three },
  buttons: { gap: Spacing.three, marginTop: Spacing.four },
});
