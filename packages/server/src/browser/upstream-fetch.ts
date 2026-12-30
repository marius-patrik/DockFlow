import { isBlockedHostname } from '@dockflow/plugin-browser/functions/browser-blocklist';
import { fetchUpstream } from '../fetch-upstream';

export const MAX_FETCH_BODY_BYTES = 64 * 1024 * 1024;

export interface UpstreamFetchResult {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: ArrayBuffer;
  finalUrl: string;
}

/**
 * Fetch upstream via the shared fetchUpstream: manual redirects with
 * per-hop SSRF + blocklist checks, credentials stripped when a hop
 * leaves their origin, response body read with a streaming cap
 * (code-review High 8-10). Bodies are buffered because the transport
 * protocol is request/response; range requests are forwarded as-is.
 */
export async function upstreamFetch(
  rawUrl: string,
  init: {
    method?: string | undefined;
    headers?: [string, string][] | undefined;
    body?: ArrayBuffer | null | undefined;
    allowLocalNetwork?: boolean | undefined;
    adBlock?: boolean | undefined;
    maxBytes?: number | undefined;
    signal?: AbortSignal | undefined;
  } = {},
): Promise<UpstreamFetchResult> {
  // Drop accept-encoding: the browser's value (br/zstd) describes what
  // Chrome can decode, not this server. Forwarding it can return a
  // body Bun did not decompress while collectResponseHeaders strips
  // content-encoding, corrupting JS/CSS rewriting downstream. Letting
  // Bun negotiate guarantees a decoded body.
  const headers: [string, string][] = [...(init.headers ?? [])].filter(
    ([key]) => key.toLowerCase() !== 'accept-encoding',
  );
  if (!headers.some(([key]) => key.toLowerCase() === 'user-agent')) {
    headers.push([
      'user-agent',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 DockflowBrowser/1.0',
    ]);
  }
  const result = await fetchUpstream(rawUrl, {
    method: init.method,
    headers,
    body: init.body ?? null,
    policy: {
      allowPrivateNetwork: init.allowLocalNetwork,
      allowLoopback: init.allowLocalNetwork,
    },
    maxBytes: init.maxBytes ?? MAX_FETCH_BODY_BYTES,
    signal: init.signal,
    intercept: init.adBlock
      ? (url) =>
          isBlockedHostname(url.hostname)
            ? {
                status: 403,
                statusText: 'Blocked by Dockflow ad/tracker blocklist',
                body: 'Blocked by Dockflow ad/tracker blocklist',
              }
            : null
      : undefined,
  });
  return { ...result, body: result.body.slice().buffer as ArrayBuffer };
}
