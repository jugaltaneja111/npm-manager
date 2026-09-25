import type { CertificateDetail as Cert } from '@/api/schemas';
import { formatNpmDate } from '@/lib/dates';
import { certTitle, providerLabel } from '@/lib/certificate-form';

import { DetailPage, ExpiryBadge, Row, Value } from './detail-parts';
import { Button, Section } from './form-controls';

export function CertificateDetail({
  cert,
  renewing,
  onRenew,
  onDelete,
}: {
  cert: Cert;
  renewing: boolean;
  onRenew: () => void;
  onDelete: () => void;
}) {
  const le = cert.provider === 'letsencrypt';
  return (
    <DetailPage
      titles={[certTitle(cert)]}
      subtitle={providerLabel(cert)}
      onDelete={onDelete}
      deleteLabel="Delete certificate"
      extraButtons={
        le ? (
          <Button
            label={renewing ? 'Renewing… (this can take a minute)' : 'Renew now'}
            onPress={onRenew}
            disabled={renewing}
          />
        ) : undefined
      }>
      <Section title="Validity">
        <Row label="Expires">
          <ExpiryBadge expiresOn={cert.expires_on} />
        </Row>
        <Row label="Expiry date">
          <Value>{formatNpmDate(cert.expires_on)}</Value>
        </Row>
        <Row label="Created">
          <Value>{formatNpmDate(cert.created_on)}</Value>
        </Row>
      </Section>
      <Section title={`Domains · ${cert.domain_names.length}`}>
        {cert.domain_names.map((d) => (
          <Row key={d} label={d}>
            <Value>{''}</Value>
          </Row>
        ))}
      </Section>
      {le && (
        <Section title="Let's Encrypt">
          <Row label="Challenge">
            <Value>{cert.meta?.dns_challenge ? 'DNS' : 'HTTP'}</Value>
          </Row>
          {cert.meta?.dns_provider && (
            <Row label="DNS provider">
              <Value>{cert.meta.dns_provider}</Value>
            </Row>
          )}
          <Row label="Key type">
            <Value>{(cert.meta?.key_type ?? 'rsa').toUpperCase()}</Value>
          </Row>
        </Section>
      )}
      {!le && (
        <Section footer="Custom certificates can't be renewed from here. Upload a new one in NPM's web UI.">
          <Row label="Provider">
            <Value>Custom upload</Value>
          </Row>
        </Section>
      )}
    </DetailPage>
  );
}
