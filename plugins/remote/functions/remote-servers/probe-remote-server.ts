import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import { resolveRemoteServerEndpoints } from '@dockflow/lib/remote-servers/resolve-remote-server-endpoints';
import { parseHealthDatabase } from './parse-health-database';

export interface RemoteServerProbeResult {
  /** True only when the origin answered like a Dockflow server. */
  ok: boolean;
  /** HTTP status when the server answered at all, else null. */
  status: number | null;
  error: string | null;
  /** Server-reported version when the health body carries one. */
  version: string | null;
  /** Server-reported database reachability, when reported. */
  database: boolean | null;
}

type FetchFn = (
  url: string,
  init: { signal: AbortSignal; credentials: 'omit'; cache: 'no-store' },
) => Promise<{ status: number; json?: () => Promise<unknown> }>;

/**
 * Test-before-switch health/version probe against the entry's own
 * origin (`GET /api/health`, CORS-open, unauthenticated). It never
 * authenticates and never sends credentials. A 200 that is not a
 * Dockflow health body is a failed probe, not a silent pass, so a
 * switch never lands on some other service by mistake.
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
      credentials: 'omit',
      cache: 'no-store',
    });
    const body = (await response.json?.().catch((error) => {
      ignoreCaughtError(
        'parse remote probe body',
        error,
        'a non-JSON health body reads as no version or database state',
      );
      return null;
    })) as Record<string, unknown> | null;
    const version = typeof body?.version === 'string' ? body.version : null;
    const database = parseHealthDatabase(body?.database);
    if (response.status < 200 || response.status >= 300) {
      return {
        ok: false,
        status: response.status,
        error: `HTTP ${response.status}`,
        version,
        database,
      };
    }
    if (body?.ok !== true) {
      return {
        ok: false,
        status: response.status,
        error: 'Not a Dockflow health response',
        version,
        database,
      };
    }
    if (database === false) {
      return {
        ok: false,
        status: response.status,
        error: 'Server database is unhealthy',
        version,
        database,
      };
    }
    return { ok: true, status: response.status, error: null, version, database };
  } catch (error) {
    return {
      ok: false,
      status: null,
      error: error instanceof Error ? error.message : 'Unreachable',
      version: null,
      database: null,
    };
  } finally {
    clearTimeout(timer);
  }
}
