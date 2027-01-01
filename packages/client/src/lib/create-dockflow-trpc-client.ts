import { endpointFetch, endpointUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import type { AppRouter } from '@dockflow/server/trpc';
import { createTRPCClient, httpBatchLink } from '@trpc/client';
import { TRPC_MAX_URL_LENGTH } from './trpc-max-url-length';

/**
 * The one tRPC client construction, shared by the shell App and
 * plugin startup so the two can never drift: same endpoint (the
 * active remote server), same endpoint-following fetch, and the same
 * canonical batch-URL cap (TRPC_MAX_URL_LENGTH — a many-panel layout
 * restore otherwise batches dozens of GET queries into one request
 * line and the whole batch fails 431).
 *
 * `url`/`fetch` overrides exist for tests, which drive the real
 * client against a stub fetch and assert the batch splitting.
 */
export function createDockflowTrpcClient(options?: {
  url?: string;
  fetch?: (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
}) {
  const fetchImpl = options?.fetch ?? endpointFetch;
  return createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url: options?.url ?? endpointUrl('/api/trpc'),
        maxURLLength: TRPC_MAX_URL_LENGTH,
        // FetchEsque's signal is `AbortSignal | undefined`; RequestInit's is
        // `AbortSignal | null` — drop an absent signal instead of passing it.
        fetch: (input, init) => {
          if (!init) return fetchImpl(input);
          const { signal, ...rest } = init;
          return fetchImpl(input, { ...rest, ...(signal ? { signal } : {}) });
        },
      }),
    ],
  });
}
