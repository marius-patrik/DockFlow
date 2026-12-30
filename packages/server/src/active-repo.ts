import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { WORKSPACE_ROOT } from './workspace-path';

/**
 * Active repo: the workspace context Files / Git / GitHub / Terminal
 * operate on (.agents/notes/requirements/repo-selector.md). Persisted per account in
 * `data/active-repo/<userId>.json`; ids are validated against an
 * allowlist of roots, client-supplied paths are never accepted.
 */

export interface ActiveRepo {
  /** `local:<name>` (workspace folder) or `clone:<owner>/<repo>`. */
  id: string;
  label: string;
  /** GitHub `owner/repo` when the remote points at GitHub. */
  fullName: string | null;
}

export interface LocalRepo extends ActiveRepo {
  kind: 'workspace' | 'clone';
  isGit: boolean;
}

/** Parent of the Dockflow root: sibling workspace folders live here. */
export const PROJECTS_DIR = path.dirname(WORKSPACE_ROOT);

const DEFAULT_NAME = path.basename(WORKSPACE_ROOT);
export const DEFAULT_REPO: ActiveRepo = {
  id: `local:${DEFAULT_NAME}`,
  label: DEFAULT_NAME,
  fullName: null,
};
/** Dockflow-managed clones of GitHub repos. */
export const CLONES_DIR = path.join(WORKSPACE_ROOT, 'data', 'repos');

const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_PATTERN = /^[A-Za-z0-9_.-]{1,100}$/;
const LOCAL_NAME_PATTERN = /^[A-Za-z0-9_.-]{1,100}$/;

export function isValidOwnerRepo(owner: string, repo: string): boolean {
  return (
    OWNER_PATTERN.test(owner) &&
    REPO_PATTERN.test(repo) &&
    repo !== '.' &&
    repo !== '..' &&
    !repo.endsWith('.git')
  );
}

/**
 * Resolve a repo id to its absolute root, or null when the id is
 * malformed, unknown, or resolves (through symlinks) outside its
 * allowlisted parent directory.
 */
export async function resolveRepoRoot(id: string): Promise<string | null> {
  let candidate: string;
  let parent: string;
  if (id.startsWith('local:')) {
    const name = id.slice('local:'.length);
    if (!LOCAL_NAME_PATTERN.test(name) || name === '.' || name === '..') return null;
    candidate = path.join(PROJECTS_DIR, name);
    parent = PROJECTS_DIR;
  } else if (id.startsWith('clone:')) {
    const [owner, repo, ...rest] = id.slice('clone:'.length).split('/');
    if (!owner || !repo || rest.length > 0 || !isValidOwnerRepo(owner, repo)) return null;
    candidate = path.join(CLONES_DIR, owner, repo);
    parent = CLONES_DIR;
  } else {
    return null;
  }
  try {
    const [realCandidate, realParent] = await Promise.all([realpath(candidate), realpath(parent)]);
    if (realCandidate === realParent) return null;
    // A parent at the filesystem root already ends with the separator;
    // appending another would reject every child (the app container's
    // workspace used to sit directly under `/`).
    const parentPrefix = realParent.endsWith(path.sep) ? realParent : realParent + path.sep;
    if (!realCandidate.startsWith(parentPrefix)) return null;
    const info = await stat(realCandidate);
    return info.isDirectory() ? realCandidate : null;
  } catch (error) {
    ignoreCaughtError(
      'resolve repo root in active repo',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
}

/** GitHub `owner/repo` from a repo's origin remote, when it is GitHub. */
export async function githubFullNameOf(root: string): Promise<string | null> {
  try {
    const config = await readFile(path.join(root, '.git', 'config'), 'utf8');
    const match =
      /url\s*=\s*(?:https?:\/\/[^/@\s]+@|https?:\/\/|git@|ssh:\/\/git@)github\.com[/:]([A-Za-z0-9-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\s*$/m.exec(
        config,
      );
    return match?.[1] ?? null;
  } catch (error) {
    ignoreCaughtError(
      'github full name of in active repo',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
}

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

interface ActiveRepoRecord {
  active: ActiveRepo;
  recent: ActiveRepo[];
}

function recordPath(userId: string, hostKey: string): string {
  // Better Auth user ids are opaque; keep only filesystem-safe chars.
  const safe = userId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 128);
  const host = hostKey.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
  const name = host === 'local' ? `${safe}.json` : `${safe}--${host}.json`;
  return path.join(WORKSPACE_ROOT, 'data', 'active-repo', name);
}

function parseActiveRepo(raw: unknown): ActiveRepo | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== 'string' || typeof record.label !== 'string') return null;
  return {
    id: record.id,
    label: record.label,
    fullName: typeof record.fullName === 'string' ? record.fullName : null,
  };
}

export async function readActiveRepoRecord(
  userId: string,
  hostKey = 'local',
): Promise<ActiveRepoRecord> {
  try {
    const parsed = JSON.parse(await readFile(recordPath(userId, hostKey), 'utf8')) as Record<
      string,
      unknown
    >;
    const active = parseActiveRepo(parsed.active);
    const recent = Array.isArray(parsed.recent)
      ? parsed.recent.map(parseActiveRepo).filter((entry) => entry !== null)
      : [];
    if (active && (hostKey !== 'local' || (await resolveRepoRoot(active.id)))) {
      return { active, recent };
    }
  } catch {
    // No record yet, or the repo vanished: Dockflow is the default.
  }
  return {
    active: hostKey === 'local' ? DEFAULT_REPO : { id: 'remote:.', label: 'Home', fullName: null },
    recent: [],
  };
}

export async function writeActiveRepo(
  userId: string,
  repo: ActiveRepo,
  hostKey = 'local',
): Promise<ActiveRepoRecord> {
  const previous = await readActiveRepoRecord(userId, hostKey);
  const recent = [repo, ...previous.recent.filter((entry) => entry.id !== repo.id)].slice(0, 8);
  const record: ActiveRepoRecord = { active: repo, recent };
  const file = recordPath(userId, hostKey);
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  await writeFile(file, JSON.stringify(record, null, 2), { encoding: 'utf8', mode: 0o600 });
  return record;
}

/** Absolute root Files/Git/Terminal operate on for this account. */
export async function activeRepoRoot(userId: string): Promise<string> {
  const { active } = await readActiveRepoRecord(userId);
  return (await resolveRepoRoot(active.id)) ?? WORKSPACE_ROOT;
}
