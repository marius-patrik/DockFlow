import type { RemoteServerEntry, RemoteServerRegistry } from './remote-server-types';

/**
 * The registry entry for the origin serving this client, seeded or
 * user-added. That server is already where the client is talking,
 * so status reflects it and the startup picker never auto-opens
 * asking the user to choose the server they are already on.
 */
export function currentOriginServer(
  registry: RemoteServerRegistry,
  origin: string | null,
): RemoteServerEntry | null {
  if (!origin) return null;
  let normalized: string;
  try {
    normalized = new URL(origin).origin;
  } catch {
    return null;
  }
  return (
    registry.servers.find((server) => {
      try {
        return new URL(server.origin).origin === normalized;
      } catch {
        return false;
      }
    }) ?? null
  );
}
