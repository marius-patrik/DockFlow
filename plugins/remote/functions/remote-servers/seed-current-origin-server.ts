import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';

/**
 * First-run seed. A web client is served by a Dockflow server by
 * construction, so offer that origin inactive in the picker (making
 * it active traps sign-in in a needs-auth dialog for the serving
 * origin). The native shell is different: Tauri serves the bundle
 * from tauri.localhost, which is not a server at all. Seeding that
 * origin suppresses the startup picker while every API call stays
 * same-origin to a dead endpoint — the black unpaired shell. Native
 * first run instead seeds the canonical local server active, so
 * restore pairs with it immediately; the entry is ordinary registry
 * data the user can edit or replace with any remote server.
 */
export const NATIVE_LOCAL_SERVER_ORIGIN = 'http://127.0.0.1:3001';

export function seedCurrentOriginServer(
  registry: RemoteServerRegistry,
  origin: string | null,
): RemoteServerRegistry {
  if (registry.servers.length > 0 || !origin) return registry;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return registry;
  }
  if (url.hostname === 'tauri.localhost') {
    return {
      servers: [
        {
          id: 'local-server',
          name: 'Local server',
          origin: NATIVE_LOCAL_SERVER_ORIGIN,
          authMethod: 'system-login' as const,
          transport: 'direct' as const,
          ssh: null,
          color: null,
          icon: null,
        },
      ],
      activeServerId: 'local-server',
    };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return registry;
  const entry = {
    id: 'current-origin',
    name: url.hostname,
    origin: url.origin,
    authMethod: 'system-login' as const,
    transport: url.hostname.endsWith('.ts.net') ? ('tailscale' as const) : ('direct' as const),
    ssh: null,
    color: null,
    icon: null,
  };
  return { servers: [entry], activeServerId: null };
}
