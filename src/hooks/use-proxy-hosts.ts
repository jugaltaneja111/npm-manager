import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Alert } from 'react-native';

import { listAccessLists } from '@/api/access-lists';
import { listCertificates } from '@/api/certificates';
import { ApiError, describeError } from '@/api/errors';
import {
  createProxyHost,
  deleteProxyHost,
  listProxyHosts,
  setProxyHostEnabled,
  updateProxyHost,
} from '@/api/proxy-hosts';
import type { ProxyHost, ProxyHostInput } from '@/api/schemas';
import type { NpmSession } from '@/api/session';

export const proxyHostsKey = (serverId: string) => ['server', serverId, 'proxy-hosts'] as const;

export function useProxyHosts(serverId: string, session: NpmSession) {
  return useQuery({ queryKey: proxyHostsKey(serverId), queryFn: () => listProxyHosts(session) });
}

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
    queryKey: ['server', serverId, 'access-lists'],
    queryFn: () => listAccessLists(session),
  });
}

/** Haptics are a nicety: never let them break an action. */
const haptic = (fn: () => Promise<void>) => {
  try {
    void fn().catch(() => {});
  } catch {
    // unavailable (e.g. tests, web)
  }
};

/** Enable/disable with an optimistic update, haptic feedback, and rollback on error. */
export function useToggleProxyHost(serverId: string, session: NpmSession) {
  const qc = useQueryClient();
  const key = proxyHostsKey(serverId);
  return useMutation({
    mutationFn: async ({ id, enabled }: { id: number; enabled: boolean }) => {
      try {
        await setProxyHostEnabled(session, id, enabled);
      } catch (err) {
        // Someone else already flipped it (e.g. in the web UI): the desired state holds.
        if (err instanceof ApiError && /already (enabled|disabled)/i.test(err.message)) return;
        throw err;
      }
    },
    onMutate: async ({ id, enabled }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<ProxyHost[]>(key);
      qc.setQueryData<ProxyHost[]>(key, (old) =>
        old?.map((h) => (h.id === id ? { ...h, enabled } : h)),
      );
      haptic(() => Haptics.selectionAsync());
      return { previous };
    },
    onError: (err, { enabled }, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
      haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
      Alert.alert(`Couldn't ${enabled ? 'enable' : 'disable'} host`, describeError(err));
    },
    // Refresh the list (nginx_online may change) and the dashboard counts.
    onSettled: () => qc.invalidateQueries({ queryKey: ['server', serverId] }),
  });
}

export function useSaveProxyHost(serverId: string, session: NpmSession) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: ProxyHostInput }) =>
      id ? updateProxyHost(session, id, body) : createProxyHost(session, body),
    onSuccess: () =>
      haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['server', serverId] }),
  });
}

export function useDeleteProxyHost(serverId: string, session: NpmSession) {
  const qc = useQueryClient();
  const key = proxyHostsKey(serverId);
  return useMutation({
    mutationFn: (id: number) => deleteProxyHost(session, id),
    onSuccess: (_, id) => {
      qc.setQueryData<ProxyHost[]>(key, (old) => old?.filter((h) => h.id !== id));
      haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    },
    onError: (err) => Alert.alert("Couldn't delete host", describeError(err)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['server', serverId] }),
  });
}

/** Native confirmation before deleting. */
export function confirmDeleteHost(host: ProxyHost, onConfirm: () => void) {
  Alert.alert(
    `Delete ${host.domain_names[0] ?? 'host'}?`,
    'The proxy host and its nginx config are removed from the server. This cannot be undone.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onConfirm },
    ],
  );
}
