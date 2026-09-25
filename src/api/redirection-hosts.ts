import { makeHostApi } from './host-resource';
import { redirectionHostSchema, type RedirectionHost, type RedirectionHostInput } from './schemas';

export const redirectionHostApi = makeHostApi<RedirectionHost, RedirectionHostInput>(
  '/nginx/redirection-hosts',
  redirectionHostSchema,
  'owner,certificate',
);
