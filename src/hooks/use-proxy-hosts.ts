import { useQuery } from '@tanstack/react-query';

import { listAccessLists } from '@/api/access-lists';
import { listCertificates } from '@/api/certificates';
import { proxyHostApi } from '@/api/proxy-hosts';
import type { ProxyHost, ProxyHostInput } from '@/api/schemas';
import type { NpmSession } from '@/api/session';

import {
  confirmDelete,
  resourceKey,
  useDeleteResource,
  useResourceList,
  useSaveResource,
  useToggleResource,
} from './use-resource';

export const proxyHostsKey = (serverId: string) => resourceKey(serverId, 'proxy-hosts');

export const useProxyHosts = (serverId: string, session: NpmSession) =>
  useResourceList(serverId, 'proxy-hosts', () => proxyHostApi.list(session));

/** Detail views read from the list cache, so optimistic toggles show everywhere at once. */
export function useProxyHost(serverId: string, session: NpmSession, id: number) {
  const query = useProxyHosts(serverId, session);
  return { ...query, host: query.data?.find((h) => h.id === id) ?? null };
}

export function useCertificateOptions(serverId: string, session: NpmSession) {
  return useQuery({
    queryKey: ['server', serverId, 'certificates'],
    queryFn: () => listCertificates(session),
  });
}

export function useAccessListOptions(serverId: string, session: NpmSession) {
  return useQuery({
    queryKey: ['server', serverId, 'access-list-names'],
    queryFn: () => listAccessLists(session),
  });
}

export const useToggleProxyHost = (serverId: string, session: NpmSession) =>
  useToggleResource<ProxyHost>(serverId, 'proxy-hosts', (id, on) =>
    proxyHostApi.setEnabled(session, id, on),
  );

export const useSaveProxyHost = (serverId: string, session: NpmSession) =>
  useSaveResource<ProxyHost, ProxyHostInput>(
    serverId,
    (body) => proxyHostApi.create(session, body),
    (id, body) => proxyHostApi.update(session, id, body),
  );

export const useDeleteProxyHost = (serverId: string, session: NpmSession) =>
  useDeleteResource<ProxyHost>(
    serverId,
    'proxy-hosts',
    (id) => proxyHostApi.remove(session, id),
    'host',
  );

export function confirmDeleteHost(host: ProxyHost, onConfirm: () => void) {
  confirmDelete(
    `Delete ${host.domain_names[0] ?? 'host'}?`,
    'The proxy host and its nginx config are removed from the server. This cannot be undone.',
    onConfirm,
  );
}
