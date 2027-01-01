import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isNativeClientOrigin } from '@dockflow/lib/remote-servers/native-client-origin';
import type {
  RemoteServerEntry,
  RemoteServerRegistry,
} from '@dockflow/lib/remote-servers/remote-server-types';

/**
 * The registry entry for the origin serving this client, seeded or
 * user-added. That server is already where the client is talking,
 * so status reflects it and the startup picker never auto-opens
 * asking the user to choose the server they are already on. The
 * native asset origin is never a server, so it matches nothing
 * even if a poisoned registry still carries it (#1899).
 */
export function currentOriginServer(
  registry: RemoteServerRegistry,
  origin: string | null,
): RemoteServerEntry | null {
  if (!origin || isNativeClientOrigin(origin)) return null;
  let normalized: string;
  try {
    normalized = new URL(origin).origin;
  } catch (error) {
    ignoreCaughtError(
      'parse current origin',
      error,
      'a malformed origin matches no registered server',
    );
    return null;
  }
  return (
    registry.servers.find((server) => {
      if (isNativeClientOrigin(server.origin)) return false;
      try {
        return new URL(server.origin).origin === normalized;
      } catch (error) {
        ignoreCaughtError(
          'parse registered server origin',
          error,
          'a malformed stored origin never matches the current one',
        );
        return false;
      }
    }) ?? null
  );
}
