import type { HostInfo } from '@dockflow/client/lib/host-types';
import { readActiveRepoRecord } from '../read-active-repo-record';
import { activeHost } from './active-host';
import { remoteRepoRel } from './remote-repo-rel';

/**
 * Selected host with its root re-rooted at the account's active repo on
 * that host (SSH slice 3). Every host-bound feature resolves this, so
 * repo selection, files, git, watch, terminal and ACP agree.
 */
export async function effectiveHost(userId: string): Promise<HostInfo> {
  const host = await activeHost(userId);
  if (host.kind === 'local') return host;
  const { active } = await readActiveRepoRecord(userId, String(host.id));
  const rel = remoteRepoRel(active.id);
  if (!rel) return host;
  const base = host.defaultPath?.trim().replace(/\/$/, '');
  return { ...host, defaultPath: base ? `${base}/${rel}` : rel };
}
