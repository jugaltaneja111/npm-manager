import { z } from 'zod';

import { proxyHostSchema, type ProxyHostInput } from './schemas';
import type { NpmSession } from './session';

const BASE = '/nginx/proxy-hosts';
const EXPAND = 'owner,access_list,certificate';
const ok = z.boolean();

export const listProxyHosts = (s: NpmSession) =>
  s.call({ path: BASE, query: { expand: EXPAND }, schema: z.array(proxyHostSchema) });

export const getProxyHost = (s: NpmSession, id: number) =>
  s.call({ path: `${BASE}/${id}`, query: { expand: EXPAND }, schema: proxyHostSchema });

export const createProxyHost = (s: NpmSession, body: ProxyHostInput) =>
  s.call({ path: BASE, method: 'POST', body: { meta: {}, ...body }, schema: proxyHostSchema });

export const updateProxyHost = (s: NpmSession, id: number, body: ProxyHostInput) =>
  s.call({ path: `${BASE}/${id}`, method: 'PUT', body, schema: proxyHostSchema });

export const deleteProxyHost = (s: NpmSession, id: number) =>
  s.call({ path: `${BASE}/${id}`, method: 'DELETE', schema: ok });

export const setProxyHostEnabled = (s: NpmSession, id: number, enabled: boolean) =>
  s.call({ path: `${BASE}/${id}/${enabled ? 'enable' : 'disable'}`, method: 'POST', schema: ok });
