import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import { resolveRemoteServerEndpoints } from '@dockflow/lib/remote-servers/resolve-remote-server-endpoints';
import type { RemoteSessionUser } from './connect-remote-server';

export async function defaultFetchSession(
  entry: RemoteServerEntry,
): Promise<RemoteSessionUser | null> {
  const response = await fetch(
    resolveRemoteServerEndpoints(entry).apiUrl('/api/auth/get-session'),
    {
      credentials: 'include',
      cache: 'no-store',
    },
  );
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error(`Session check answered HTTP ${response.status}`);
  const body: unknown = await response.json().catch((error) => {
    ignoreCaughtError(
      'parse remote session body',
      error,
      'a non-JSON session body reads as no signed-in user',
    );
    return null;
  });
  const user = body && typeof body === 'object' ? (body as Record<string, unknown>).user : null;
  if (!user || typeof user !== 'object') return null;
  const record = user as Record<string, unknown>;
  if (typeof record.id !== 'string' || !record.id) return null;
  return {
    userId: record.id,
    username: typeof record.name === 'string' && record.name ? record.name : null,
  };
}
