import { useQueries } from '@tanstack/react-query';

import { listCertificates } from '@/api/certificates';
import { HOST_TYPES, listHostSummaries, type HostType } from '@/api/hosts';
import type { NpmSession } from '@/api/session';
import {
  countHosts,
  expiringCertificates,
  offlineHosts,
  type DashboardCounts,
} from '@/lib/dashboard';

const hostTypes = Object.keys(HOST_TYPES) as HostType[];

export function useDashboard(serverId: string, session: NpmSession) {
  return useQueries({
    queries: [
      ...hostTypes.map((type) => ({
        queryKey: ['server', serverId, 'hosts', type],
        queryFn: () => listHostSummaries(session, type),
      })),
      {
        queryKey: ['server', serverId, 'certificates'],
        queryFn: () => listCertificates(session),
      },
    ],
    combine: (results) => {
      const hostResults = results.slice(0, hostTypes.length);
      const certResult = results[hostTypes.length];
      const counts = Object.fromEntries(
        hostTypes.map((t, i) => {
          const data = hostResults[i].data;
          return [t, data ? countHosts(data as Parameters<typeof countHosts>[0]) : null];
        }),
      ) as Record<HostType, DashboardCounts[HostType] | null>;
      const offline = hostTypes.flatMap((t, i) =>
        offlineHosts(t, (hostResults[i].data ?? []) as Parameters<typeof countHosts>[0]),
      );
      const certs = certResult.data as Parameters<typeof expiringCertificates>[0] | undefined;
      return {
        counts,
        offline,
        certificateCount: certs?.length ?? null,
        expiring: certs ? expiringCertificates(certs) : null,
        error: results.find((r) => r.error)?.error ?? null,
        isLoading: results.some((r) => r.isLoading),
        isRefetching: results.some((r) => r.isRefetching),
        refetch: () => Promise.all(results.map((r) => r.refetch())),
      };
    },
  });
}
