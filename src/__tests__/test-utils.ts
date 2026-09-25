type Reply = {
  status?: number;
  body?: unknown;
  raw?: string;
  throws?: Error;
  /** Hold the reply until this settles (to observe optimistic UI). */
  wait?: Promise<unknown>;
};

/** Scripted global fetch: each call pops the next reply for its "METHOD path". */
export function mockFetch(routes: Record<string, Reply | Reply[]>) {
  const queues = new Map(
    Object.entries(routes).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]),
  );
  const calls: { key: string; auth?: string; body?: unknown }[] = [];
  const fetchMock = jest.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    const key = `${init?.method ?? 'GET'} ${url.pathname.replace(/^\/api/, '')}`;
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({
      key,
      auth: headers.Authorization,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const queue = queues.get(key);
    const reply = queue && (queue.length > 1 ? queue.shift()! : queue[0]);
    if (!reply) throw new Error(`Unexpected fetch ${key}`);
    if (reply.wait) await reply.wait;
    if (reply.throws) throw reply.throws;
    const text = reply.raw ?? (reply.body === undefined ? '' : JSON.stringify(reply.body));
    return {
      ok: (reply.status ?? 200) < 400,
      status: reply.status ?? 200,
      text: async () => text,
    } as Response;
  });
  global.fetch = fetchMock as unknown as typeof fetch;
  return { fetchMock, calls };
}

export const npmError = (status: number, message: string) => ({
  status,
  body: { error: { code: status, message } },
});

export function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}
