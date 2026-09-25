import { z } from 'zod';

import type { NpmSession } from './session';

/**
 * NPM's four host types share one REST shape: list/get/create/update/delete plus
 * POST /{id}/enable and /{id}/disable (which return a bare `true`).
 */
export function makeHostApi<T extends { id: number }, Input extends object>(
  base: string,
  schema: z.ZodType<T>,
  expand: string,
) {
  const ok = z.boolean();
  return {
    list: (s: NpmSession) => s.call({ path: base, query: { expand }, schema: z.array(schema) }),
    get: (s: NpmSession, id: number) =>
      s.call({ path: `${base}/${id}`, query: { expand }, schema }),
    create: (s: NpmSession, body: Input) =>
      s.call({ path: base, method: 'POST', body: { meta: {}, ...body }, schema }),
    update: (s: NpmSession, id: number, body: Input) =>
      s.call({ path: `${base}/${id}`, method: 'PUT', body, schema }),
    remove: (s: NpmSession, id: number) =>
      s.call({ path: `${base}/${id}`, method: 'DELETE', schema: ok }),
    setEnabled: (s: NpmSession, id: number, enabled: boolean) =>
      s.call({
        path: `${base}/${id}/${enabled ? 'enable' : 'disable'}`,
        method: 'POST',
        schema: ok,
      }),
  };
}

export type HostApi<T extends { id: number }, Input extends object> = ReturnType<
  typeof makeHostApi<T, Input>
>;
