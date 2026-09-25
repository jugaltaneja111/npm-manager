import { makeHostApi } from './host-resource';
import { deadHostSchema, type DeadHost, type DeadHostInput } from './schemas';

export const deadHostApi = makeHostApi<DeadHost, DeadHostInput>(
  '/nginx/dead-hosts',
  deadHostSchema,
  'owner,certificate',
);
