import type { GithubRepoRef } from '@dockflow/lib/github-remote';

/** Parse https/ssh/scp-style GitHub remote URLs; null for non-GitHub. */
export function parseGithubRemote(url: string): GithubRepoRef | null {
  const trimmed = url.trim();
  const match =
    /^(?:https?:\/\/|ssh:\/\/git@|git@)github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(
      trimmed,
    );
  if (!match) return null;
  const [, owner, name] = match;
  if (!owner || !name) return null;
  return { owner, name };
}
