jest.setTimeout(60_000);

/*
 * NPM reloads nginx after every host change, and the reload closes idle kept-alive connections.
 * Node's fetch reuses connections aggressively, so a request sent on one at that moment fails before
 * reaching NPM (measured: ~1% during reloads, zero with a fresh connection per request), and several
 * pooled connections can be stale at once. The app repeats reads once and React Query retries loads;
 * the tests call the API directly, so here every request gets a few spaced-out extra tries.
 */
const RETRY_DELAYS_MS = [250, 500, 1000];
const nodeFetch = global.fetch;
global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await nodeFetch(input, init);
    } catch (err) {
      // Node's fetch errors come from another realm than Jest's globals, so `instanceof` can't be used.
      if (init?.signal?.aborted || (err as Error)?.name !== 'TypeError') throw err;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  return nodeFetch(input, init);
}) as typeof fetch;
