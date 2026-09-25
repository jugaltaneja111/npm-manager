import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from 'react-native';

import {
  createLetsEncryptCertificate,
  deleteCertificate,
  listCertificateDetails,
  listDnsProviders,
  renewCertificate,
} from '@/api/certificates';
import { describeError, sentence } from '@/api/errors';
import type { CertificateDetail, LetsEncryptInput } from '@/api/schemas';
import type { NpmSession } from '@/api/session';
import { NEW_CERTIFICATE, newCertificateRequest } from '@/lib/form-fields';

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

type NewCertValues = {
  certificate_id: number;
  le_challenge: 'http' | 'dns';
  le_dns_provider: string;
  le_dns_credentials: string;
  le_propagation: string;
};

/**
 * Saves a host whose form may say "new Let's Encrypt certificate": requests the certificate first
 * (nothing is saved if that fails), selects it in the form via `select` so a retry doesn't request
 * another, then saves the host with the new certificate id.
 */
export function useSaveWithCertificate(serverId: string, session: NpmSession) {
  const create = useCreateLetsEncrypt(serverId, session);
  const [requesting, setRequesting] = useState(false);

  const run = async <V extends NewCertValues>(
    values: V,
    domains: string[],
    select: (certificateId: number) => void,
    save: (values: V) => Promise<unknown>,
  ) => {
    if (values.certificate_id !== NEW_CERTIFICATE) return save(values);
    setRequesting(true);
    let certificateId: number;
    try {
      certificateId = (await create.mutateAsync(newCertificateRequest(values, domains))).id;
    } finally {
      setRequesting(false);
    }
    select(certificateId);
    try {
      return await save({ ...values, certificate_id: certificateId });
    } catch (err) {
      throw new Error(
        `${sentence(describeError(err))} The new certificate was issued and is now selected, so saving again won't request another.`,
      );
    }
  };
  return { run, requesting };
}
