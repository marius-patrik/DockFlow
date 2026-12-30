import { activeHost } from '../hosts/active-host';
import { listRemoteRepos } from '../hosts/list-remote-repos';
import { listLocalRepos } from '../list-local-repos';

/** Lower-cased owner/repo names already cloned on the active host. */
export async function clonedFullNames(userId: string): Promise<Set<string>> {
  const host = await activeHost(userId);
  const local = host.kind === 'ssh' ? await listRemoteRepos(host) : await listLocalRepos();
  return new Set(
    local
      .map((repo) => repo.fullName?.toLowerCase())
      .filter((fullName): fullName is string => Boolean(fullName)),
  );
}
