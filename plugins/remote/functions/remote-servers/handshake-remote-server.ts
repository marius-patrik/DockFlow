import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import { resolveRemoteServerEndpoints } from '@dockflow/lib/remote-servers/resolve-remote-server-endpoints';
import { parseHealthDatabase } from './parse-health-database';

/**
 * Health/version handshake run before a server becomes active
 * (test-before-switch): GET the entry's own `/api/health`, parse
 * junk-tolerantly, and report honestly. No credentials are sent —
 * reachability and identity of the deployment are proven before any
 * login is attempted against it.
 *
 * The current server answers `{ ok, database }` with no version, so
 * a missing version is reported as `version: null` and only fails
 * the handshake when the caller requires one (`requireVersion`) or
 * pins an expected version (`expectedVersion`, exact match). Both
 * are adjustable per call; nothing is hardcoded.
 */
export interface RemoteServerHandshake {
  ok: boolean;
  /** HTTP status when the server answered at all, else null. */
  status: number | null;
  /** Server-reported database health, null when unreported. */
  database: boolean | null;
  /** Server-reported version, null when the deployment omits it. */
  version: string | null;
  error: string | null;
}

export interface RemoteServerHandshakeOptions {
  fetchFn?: (
    url: string,
    init: { signal: AbortSignal; credentials: RequestCredentials },
  ) => Promise<{ status: number; json: () => Promise<unknown> }>;
  timeoutMs?: number;
  expectedVersion?: string;
  requireVersion?: boolean;
}

export async function handshakeRemoteServer(
  entry: RemoteServerEntry,
  options: RemoteServerHandshakeOptions = {},
): Promise<RemoteServerHandshake> {
  const fetchFn = options.fetchFn ?? ((url, init) => fetch(url, init));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 5000);
  try {
    const response = await fetchFn(resolveRemoteServerEndpoints(entry).healthUrl, {
      signal: controller.signal,
      credentials: 'omit',
    });
    const body: unknown = await response.json().catch((error) => {
      ignoreCaughtError(
        'parse remote handshake body',
        error,
        'a non-JSON health body reads as no version or database state',
      );
      return null;
    });
    const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const database = parseHealthDatabase(record.database);
    const version =
      typeof record.version === 'string' && record.version.trim()
        ? record.version.trim().slice(0, 100)
        : null;
    const statusOk = response.status >= 200 && response.status < 300;
    const reportedOk = record.ok === true;
    let error: string | null = null;
    if (!statusOk) error = `Health check answered HTTP ${response.status}`;
    else if (!reportedOk) error = 'Server did not report ok';
    else if (database === false) error = 'Server database is unhealthy';
    else if (options.requireVersion && !version) error = 'Server reported no version';
    else if (options.expectedVersion && version !== options.expectedVersion) {
      error = `Server version ${version ?? 'unknown'} != expected ${options.expectedVersion}`;
    }
    return { ok: error === null, status: response.status, database, version, error };
  } catch (caught) {
    return {
      ok: false,
      status: null,
      database: null,
      version: null,
      error: caught instanceof Error ? caught.message : 'Unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}
