import { makeHostApi } from './host-resource';
import { streamSchema, type Stream, type StreamInput } from './schemas';

export const streamApi = makeHostApi<Stream, StreamInput>(
  '/nginx/streams',
  streamSchema,
  'owner,certificate',
);
