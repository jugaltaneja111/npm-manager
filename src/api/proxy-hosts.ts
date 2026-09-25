import { makeHostApi } from './host-resource';
import { proxyHostSchema, type ProxyHost, type ProxyHostInput } from './schemas';

export const proxyHostApi = makeHostApi<ProxyHost, ProxyHostInput>(
  '/nginx/proxy-hosts',
  proxyHostSchema,
  'owner,access_list,certificate',
);

export const listProxyHosts = proxyHostApi.list;
export const getProxyHost = proxyHostApi.get;
export const createProxyHost = proxyHostApi.create;
export const updateProxyHost = proxyHostApi.update;
export const deleteProxyHost = proxyHostApi.remove;
export const setProxyHostEnabled = proxyHostApi.setEnabled;
