import type { HostInfo } from '@dockflow/client/lib/host-types';
import { effectiveHost } from '../hosts/effective-host';

/** Selected SSH host, or null for Local fast paths. */
export async function remoteHost(userId: string): Promise<HostInfo | null> {
  const host = await effectiveHost(userId);
  return host.kind === 'ssh' ? host : null;
}
