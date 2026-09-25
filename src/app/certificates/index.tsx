import type { CertificateDetail as Cert } from '@/api/schemas';
import type { NpmSession } from '@/api/session';
import { Badge } from '@/components/badge';
import { CertificateDetail } from '@/components/certificate-detail';
import { ExpiryBadge } from '@/components/detail-parts';
import { NoServer } from '@/components/no-server';
import { ResourceList } from '@/components/resource-list';
import type { RowAction } from '@/components/resource-row';
import {
  confirmDeleteCertificate,
  useCertificateDetails,
  useDeleteCertificate,
  useRenewCertificate,
} from '@/hooks/use-certificates';
import { useActiveSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { certificateAccessors, certTitle, daysLeft, providerLabel } from '@/lib/certificate-form';

export default function CertificatesScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return (
    <Certificates key={active.server.id} serverId={active.server.id} session={active.session} />
  );
}

function Certificates({ serverId, session }: { serverId: string; session: NpmSession }) {
  const theme = useTheme();
  const query = useCertificateDetails(serverId, session);
  const renew = useRenewCertificate(serverId, session);
  const remove = useDeleteCertificate(serverId, session);
  const renewing = (c: Cert) => renew.isPending && renew.variables === c.id;
  const del = (c: Cert, clear: () => void) =>
    confirmDeleteCertificate(certTitle(c), () => {
      clear();
      remove.mutate(c.id);
    });

  return (
    <ResourceList
      query={query}
      accessors={certificateAccessors}
      describe={(c) => {
        const days = daysLeft(c);
        return {
          title: certTitle(c),
          subtitle: c.domain_names.join(', '),
          status: 'none',
          a11ySummary: `${certTitle(c)}, ${providerLabel(c)}, ${
            days === null ? 'expiry unknown' : days < 0 ? 'expired' : `expires in ${days} days`
          }`,
          badges: (
            <>
              <ExpiryBadge expiresOn={c.expires_on} />
              <Badge label={providerLabel(c)} />
              {renewing(c) && <Badge label="Renewing…" tone="warning" />}
            </>
          ),
        };
      }}
      actionsFor={(c, clear) => {
        const actions: RowAction[] = [];
        if (c.provider === 'letsencrypt' && !renewing(c)) {
          actions.push({ label: 'Renew', color: theme.tint, onPress: () => renew.mutate(c.id) });
        }
        actions.push({ label: 'Delete', color: theme.danger, onPress: () => del(c, clear) });
        return actions;
      }}
      renderDetail={(c, clear) => (
        <CertificateDetail
          cert={c}
          renewing={renewing(c)}
          onRenew={() => renew.mutate(c.id)}
          onDelete={() => del(c, clear)}
        />
      )}
      detailHref={(id) => ({ pathname: '/certificates/[id]', params: { id } })}
      newHref="/certificates/new"
      newLabel="Request certificate"
      noun="certificates"
      searchPlaceholder="Search names or domains"
    />
  );
}
