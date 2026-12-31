import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { CLONES_DIR, DEFAULT_REPO, type LocalRepo, PROJECTS_DIR } from './active-repo';
import { githubFullNameOf } from './github-full-name-of';
import { resolveRepoRoot } from './resolve-repo-root';

async function describeRepo(
  id: string,
  label: string,
  root: string,
  kind: LocalRepo['kind'],
): Promise<LocalRepo> {
  const isGit = existsSync(path.join(root, '.git'));
  return {
    id,
    label,
    kind,
    isGit,
    fullName: isGit ? await githubFullNameOf(root) : null,
  };
}

/** Workspace folders (Dockflow + siblings) and Dockflow clones. */
export async function listLocalRepos(): Promise<LocalRepo[]> {
  const repos: LocalRepo[] = [];
  const siblings = await readdir(PROJECTS_DIR, { withFileTypes: true }).catch((error: unknown) => {
    ignoreCaughtError(
      'list local repos in active repo',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [];
  });
  for (const entry of siblings) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const root = await resolveRepoRoot(`local:${entry.name}`);
    if (!root) continue;
    repos.push(await describeRepo(`local:${entry.name}`, entry.name, root, 'workspace'));
  }
  const owners = await readdir(CLONES_DIR, { withFileTypes: true }).catch((error: unknown) => {
    ignoreCaughtError(
      'siblings in active repo',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [];
  });
  for (const owner of owners) {
    if (!owner.isDirectory()) continue;
    const clones = await readdir(path.join(CLONES_DIR, owner.name), {
      withFileTypes: true,
    }).catch((error: unknown) => {
      ignoreCaughtError(
        'owners in active repo',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return [];
    });
    for (const clone of clones) {
      if (!clone.isDirectory()) continue;
      const fullName = `${owner.name}/${clone.name}`;
      const root = await resolveRepoRoot(`clone:${fullName}`);
      if (!root) continue;
      const described = await describeRepo(`clone:${fullName}`, clone.name, root, 'clone');
      repos.push({ ...described, fullName: described.fullName ?? fullName });
    }
  }
  repos.sort((a, b) => {
    if (a.id === DEFAULT_REPO.id) return -1;
    if (b.id === DEFAULT_REPO.id) return 1;
    return a.label.localeCompare(b.label);
  });
  return repos;
}
