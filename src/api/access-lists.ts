import { z } from 'zod';

import { accessListSchema, accessListSummarySchema, type AccessListInput } from './schemas';
import type { NpmSession } from './session';

const BASE = '/nginx/access-lists';
const EXPAND = 'items,clients';

/** Names and ids only, for the proxy host picker. */
export const listAccessLists = (s: NpmSession) =>
  s.call({ path: BASE, schema: z.array(accessListSummarySchema) });

export const listAccessListDetails = (s: NpmSession) =>
  s.call({ path: BASE, query: { expand: EXPAND }, schema: z.array(accessListSchema) });

export const createAccessList = (s: NpmSession, body: AccessListInput) =>
  s.call({ path: BASE, method: 'POST', body, schema: accessListSchema });

export const updateAccessList = (s: NpmSession, id: number, body: AccessListInput) =>
  s.call({ path: `${BASE}/${id}`, method: 'PUT', body, schema: accessListSchema });

export const deleteAccessList = (s: NpmSession, id: number) =>
  s.call({ path: `${BASE}/${id}`, method: 'DELETE', schema: z.boolean() });
