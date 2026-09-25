import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Alert } from 'react-native';

import { ApiError, describeError } from '@/api/errors';

/** Haptics are a nicety: never let them break an action. */
export const haptic = (fn: () => Promise<void>) => {
  try {
    void fn().catch(() => {});
  } catch {
    // unavailable (tests, web)
  }
};
export const hapticSuccess = () =>
  haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
const hapticError = () =>
  haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));

export const resourceKey = (serverId: string, resource: string) =>
  ['server', serverId, resource] as const;

export function useResourceList<T>(serverId: string, resource: string, fetch: () => Promise<T[]>) {
  return useQuery({ queryKey: resourceKey(serverId, resource), queryFn: fetch });
}

/** Enable/disable with an optimistic update, haptic feedback and rollback on error. */
export function useToggleResource<T extends { id: number; enabled: boolean }>(
  serverId: string,
  resource: string,
  setEnabled: (id: number, enabled: boolean) => Promise<unknown>,
) {
  const qc = useQueryClient();
  const key = resourceKey(serverId, resource);
  return useMutation({
    mutationFn: async ({ id, enabled }: { id: number; enabled: boolean }) => {
      try {
        await setEnabled(id, enabled);
      } catch (err) {
        // Someone else already flipped it (e.g. in the web UI): the desired state holds.
        if (err instanceof ApiError && /already (enabled|disabled)/i.test(err.message)) return;
        throw err;
      }
    },
    onMutate: async ({ id, enabled }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<T[]>(key);
      qc.setQueryData<T[]>(key, (old) => old?.map((h) => (h.id === id ? { ...h, enabled } : h)));
      haptic(() => Haptics.selectionAsync());
      return { previous };
    },
    onError: (err, { enabled }, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
      hapticError();
      Alert.alert(`Couldn't ${enabled ? 'enable' : 'disable'} host`, describeError(err));
    },
    // Refresh everything for this server: the item (nginx_online may change) and dashboard counts.
    onSettled: () => qc.invalidateQueries({ queryKey: ['server', serverId] }),
  });
}

export function useSaveResource<T, I>(
  serverId: string,
  create: (body: I) => Promise<T>,
  update: (id: number, body: I) => Promise<T>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: I }) => (id ? update(id, body) : create(body)),
    onSuccess: hapticSuccess,
    onSettled: () => qc.invalidateQueries({ queryKey: ['server', serverId] }),
  });
}

export function useDeleteResource<T extends { id: number }>(
  serverId: string,
  resource: string,
  remove: (id: number) => Promise<unknown>,
  noun = 'item',
) {
  const qc = useQueryClient();
  const key = resourceKey(serverId, resource);
  return useMutation({
    mutationFn: remove,
    onSuccess: (_, id) => {
      qc.setQueryData<T[]>(key, (old) => old?.filter((h) => h.id !== id));
      hapticSuccess();
    },
    onError: (err) => Alert.alert(`Couldn't delete ${noun}`, describeError(err)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['server', serverId] }),
  });
}

/** Native destructive confirmation. */
export function confirmDelete(title: string, message: string, onConfirm: () => void) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onConfirm },
  ]);
}
