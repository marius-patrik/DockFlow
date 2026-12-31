import type { CloneCommands } from '@dockflow/lib/github-code';
import { originFor } from '@dockflow/lib/github-code-origin-for';
import { GITHUB_DOTCOM } from '@dockflow/lib/github-enterprise';
import { normalizeGithubHostname } from '@dockflow/lib/normalize-github-hostname';

/** Clone URLs/commands for the repo-home Code menu, on the connected host. */
export function cloneCommands(fullName: string, hostname?: string | null): CloneCommands {
  let host = GITHUB_DOTCOM;
  try {
    host = normalizeGithubHostname(hostname ?? GITHUB_DOTCOM);
  } catch {
    host = GITHUB_DOTCOM;
  }
  const sshHost = host.split(':')[0];
  return {
    https: `${originFor(host)}/${fullName}.git`,
    ssh: `git@${sshHost}:${fullName}.git`,
    cli:
      host === GITHUB_DOTCOM
        ? `gh repo clone ${fullName}`
        : `GH_HOST=${host} gh repo clone ${fullName}`,
  };
}
