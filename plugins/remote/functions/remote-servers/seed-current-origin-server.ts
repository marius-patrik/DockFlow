import {
  DEFAULT_LOCAL_SERVER_ORIGIN,
  isNativeClientOrigin,
} from '@dockflow/lib/remote-servers/native-client-origin';
import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';

/**
 * First-run seed. A web client is served by a Dockflow server by
 * construction, so offer that origin inactive in the picker (making
 * it active traps sign-in in a needs-auth dialog for the serving
 * origin). The native shell is different: Tauri serves the bundle
 * from its asset origin (native-client-origin.ts), which is not a
 * server at all. Seeding that origin suppresses the startup picker
 * while every API call stays same-origin to a dead endpoint — the
 * black unpaired shell (#1899). Native first run instead seeds the
 * canonical local server active, so restore pairs with it
 * immediately; the entry is ordinary registry data the user can
 * edit or replace with any remote server. A registry poisoned by
 * the old seeding (native asset origin stored as a server) is
 * cleaned here too, so existing installs recover instead of
 * staying black.
 */
export function seedCurrentOriginServer(
  registry: RemoteServerRegistry,
  origin: string | null,
): RemoteServerRegistry {
  const cleaned = registry.servers.filter((server) => !isNativeClientOrigin(server.origin));
  const poisoned = cleaned.length !== registry.servers.length;
  const base: RemoteServerRegistry = poisoned
    ? {
        servers: cleaned,
        activeServerId: cleaned.some((server) => server.id === registry.activeServerId)
          ? registry.activeServerId
          : null,
      }
    : registry;
  if (base.servers.length > 0 || !origin) return base;
  if (isNativeClientOrigin(origin)) {
    return {
      servers: [
        {
          id: 'local-server',
          name: 'Local server',
          origin: DEFAULT_LOCAL_SERVER_ORIGIN,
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
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return base;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return base;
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
