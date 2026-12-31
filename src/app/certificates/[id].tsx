import { Stack, useLocalSearchParams } from 'expo-router';
import { goBackOr } from '@/lib/navigation';
import { ActivityIndicator, Text } from 'react-native';

import type { NpmSession } from '@/api/session';
import { CertificateDetail } from '@/components/certificate-detail';
import { ErrorView, StaleNotice } from '@/components/error-view';
import { NoServer } from '@/components/no-server';
import {
  confirmDeleteCertificate,
  useCertificateDetails,
  useDeleteCertificate,
  useRenewCertificate,
} from '@/hooks/use-certificates';
import { useLeaveOnServerSwitch } from '@/hooks/use-bound-server';
import { useActiveSession } from '@/hooks/use-session';
import { certTitle } from '@/lib/certificate-form';

export default function CertificateScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return <Detail serverId={active.server.id} session={active.session} />;
}

function Detail({ serverId, session }: { serverId: string; session: NpmSession }) {
  useLeaveOnServerSwitch('/certificates');
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const query = useCertificateDetails(serverId, session);
  const renew = useRenewCertificate(serverId, session);
  const remove = useDeleteCertificate(serverId, session);
  const cert = query.data?.find((c) => c.id === id);

  if (query.isLoading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (query.error && !query.data)
    return (
      <ErrorView
        error={query.error}
        actions={[{ label: 'Retry', onPress: () => void query.refetch() }]}
      />
    );
  if (!cert) return <Text style={{ padding: 16 }}>This certificate no longer exists.</Text>;

  return (
    <>
      <Stack.Screen options={{ title: certTitle(cert) }} />
      <CertificateDetail
        cert={cert}
        renewing={renew.isPending}
        onRenew={() => renew.mutate(cert.id)}
        onDelete={() =>
          confirmDeleteCertificate(certTitle(cert), () =>
            remove.mutate(cert.id, { onSuccess: () => goBackOr('/certificates') }),
          )
        }
      />
      <StaleNotice error={query.error} onRetry={() => void query.refetch()} />
    </>
  );
}
