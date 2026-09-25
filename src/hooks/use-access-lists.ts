import {
  createAccessList,
  deleteAccessList,
  listAccessListDetails,
  updateAccessList,
} from '@/api/access-lists';
import type { AccessList, AccessListInput } from '@/api/schemas';
import type { NpmSession } from '@/api/session';

import { confirmDelete, useDeleteResource, useResourceList, useSaveResource } from './use-resource';

const KEY = 'access-lists';

export const useAccessLists = (serverId: string, session: NpmSession) =>
  useResourceList(serverId, KEY, () => listAccessListDetails(session));

export const useSaveAccessList = (serverId: string, session: NpmSession) =>
  useSaveResource<AccessList, AccessListInput>(
    serverId,
    (body) => createAccessList(session, body),
    (id, body) => updateAccessList(session, id, body),
  );

export const useDeleteAccessList = (serverId: string, session: NpmSession) =>
  useDeleteResource<AccessList>(
    serverId,
    KEY,
    (id) => deleteAccessList(session, id),
    'access list',
  );

export const confirmDeleteAccessList = (a: AccessList, onConfirm: () => void) =>
  confirmDelete(
    `Delete ${a.name}?`,
    a.proxy_host_count > 0
      ? `${a.proxy_host_count} proxy host${a.proxy_host_count === 1 ? ' uses' : 's use'} this list and will become publicly accessible. This cannot be undone.`
      : 'This cannot be undone.',
    onConfirm,
  );
