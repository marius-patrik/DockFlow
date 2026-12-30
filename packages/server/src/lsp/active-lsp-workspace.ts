import type { HostInfo } from '@dockflow/client/lib/host-types';
import { activeRepoRoot } from '../active-repo-root';
import { effectiveHost } from '../hosts/effective-host';
import { probeRemoteServer } from './probe-remote-server';
import type { LanguageServerDefinition } from './registry';

/** Selected host + its absolute workspace root for this account. */
export async function activeLspWorkspace(
  userId: string,
  definition: LanguageServerDefinition,
): Promise<{ host: HostInfo; workspaceRoot: string }> {
  const host = await effectiveHost(userId);
  if (host.kind === 'local') return { host, workspaceRoot: await activeRepoRoot(userId) };
  const probe = await probeRemoteServer(host, definition);
  return { host, workspaceRoot: probe.workspaceRoot };
}
