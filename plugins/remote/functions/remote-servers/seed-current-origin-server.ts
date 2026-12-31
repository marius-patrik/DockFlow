import { isNativeClientOrigin } from '@dockflow/lib/remote-servers/native-client-origin';
import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';

/**
 * First-run seed: the origin serving this client is a Dockflow
 * server by construction, so offer it as the initial entry instead
 * of asking the user to type their own address back in. Only for a
 * genuinely empty, never-saved registry — a user who removed every
 * server stays removed. Nothing is hardcoded: the entry is derived
 * from wherever the client was actually loaded from. The native
 * (Tauri) asset origin is the exception: no server served that
 * client, so seeding it would invent a server that cannot answer
 * and suppress the first-run picker. The seed is
 * NOT made active: activating it on first load runs the remote
 * session restore before local sign-in and traps the user in a
 * needs-auth dialog for the very origin serving them (e2e-proven).
 * The entry sits in the picker ready to select instead.
 */
export function seedCurrentOriginServer(
  registry: RemoteServerRegistry,
  origin: string | null,
): RemoteServerRegistry {
  if (registry.servers.length > 0 || !origin || isNativeClientOrigin(origin)) return registry;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return registry;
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
