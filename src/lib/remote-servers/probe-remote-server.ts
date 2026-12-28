import type { RemoteServerEntry } from './remote-server-types';
import { resolveRemoteServerEndpoints } from './resolve-remote-server-endpoints';

export interface RemoteServerProbeResult {
  ok: boolean;
  /** HTTP status when the server answered at all, else null. */
  status: number | null;
  error: string | null;
}

type FetchFn = (url: string, init: { signal: AbortSignal }) => Promise<{ status: number }>;

/**
 * Test-before-switch health probe against the entry's own origin.
 * Reachability only — it never authenticates and never sends
 * credentials, so a failed probe is reported, not hidden.
 */
export async function probeRemoteServer(
  entry: RemoteServerEntry,
  options: { fetchFn?: FetchFn; timeoutMs?: number } = {},
): Promise<RemoteServerProbeResult> {
  const fetchFn = options.fetchFn ?? ((url, init) => fetch(url, init));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 5000);
  try {
    const response = await fetchFn(resolveRemoteServerEndpoints(entry).healthUrl, {
      signal: controller.signal,
    });
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      error: null,
    };
  } catch (error) {
    return {
      ok: false,
      status: null,
      error: error instanceof Error ? error.message : 'Unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}
