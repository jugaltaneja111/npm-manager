import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'react-native';

import {
  createLetsEncryptCertificate,
  deleteCertificate,
  listCertificateDetails,
  listDnsProviders,
  renewCertificate,
} from '@/api/certificates';
import { describeError } from '@/api/errors';
import type { CertificateDetail, LetsEncryptInput } from '@/api/schemas';
import type { NpmSession } from '@/api/session';

import { confirmDelete, hapticSuccess, useDeleteResource, useResourceList } from './use-resource';

// Separate from the 'certificates' summary query used by pickers and the dashboard.
const KEY = 'certificate-details';

export const useCertificateDetails = (serverId: string, session: NpmSession) =>
  useResourceList(serverId, KEY, () => listCertificateDetails(session));

export const useDnsProviders = (serverId: string, session: NpmSession) =>
  useQuery({
    queryKey: ['server', serverId, 'dns-providers'],
    queryFn: () => listDnsProviders(session),
    staleTime: Infinity,
  });

export function useCreateLetsEncrypt(serverId: string, session: NpmSession) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LetsEncryptInput) => createLetsEncryptCertificate(session, input),
    onSuccess: hapticSuccess,
    onSettled: () => qc.invalidateQueries({ queryKey: ['server', serverId] }),
  });
}

/** Renew runs certbot inside the request (up to minutes); callers show progress per id. */
export function useRenewCertificate(serverId: string, session: NpmSession) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => renewCertificate(session, id),
    onSuccess: (cert) => {
      hapticSuccess();
      Alert.alert('Certificate renewed', `${cert.nice_name || cert.domain_names[0]} was renewed.`);
    },
    onError: (err) => Alert.alert("Couldn't renew certificate", describeError(err)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['server', serverId] }),
  });
}

export const useDeleteCertificate = (serverId: string, session: NpmSession) =>
  useDeleteResource<CertificateDetail>(
    serverId,
    KEY,
    (id) => deleteCertificate(session, id),
    'certificate',
  );

export const confirmDeleteCertificate = (title: string, onConfirm: () => void) =>
  confirmDelete(
    `Delete ${title}?`,
    'Hosts using this certificate will stop serving HTTPS. This cannot be undone.',
    onConfirm,
  );
