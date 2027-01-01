/**
 * Every Dockflow version manifest, discovered from the tree so a new
 * package, plugin or app is stamped automatically: root plus
 * `packages/*`, `plugins/*` and `apps/*` package.json and Cargo.toml,
 * and every `apps/*` Tauri config. One scheme everywhere
 * (.agents/requirements/commit-count-versioning.md): `<major>.<minor>.<build>`
 * with the build number equal to the total commit count. Stamping also rewrites the workspace versions
 * recorded in bun.lock, so a committed stamp keeps
 * `bun install --frozen-lockfile` green. `app-version.ts --write`
 * (promotion snapshot) and `release-version.ts --stamp-version` (CI checkout)
 * both stamp through here, so no manifest can drift onto its own
 * scheme.
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

export interface VersionManifest {
  /** Repo-relative path, forward slashes. */
  path: string;
  kind: 'json' | 'cargo';
}

export const JSON_VERSION = /"version":\s*"([^"]*)"/;

export const CARGO_VERSION = /^version = "([^"]*)"$/m;

export interface VersionManifestCheck {
  /** The unified version, or null when manifests disagree / are invalid. */
  version: string | null;
  /** Every manifest's current version, keyed by repo-relative path. */
  versions: Record<string, string>;
  /** Named problems; empty means the gate passes. */
  problems: string[];
}

function childManifests(
  root: string,
  parent: string,
  fileName: string,
  kind: VersionManifest['kind'],
): VersionManifest[] {
  const parentDir = path.join(root, parent);
  if (!existsSync(parentDir)) return [];
  return readdirSync(parentDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${parent}/${entry.name}/${fileName}`)
    .filter((relative) => existsSync(path.join(root, relative)))
    .sort()
    .map((relative) => ({ path: relative, kind }));
}

/**
 * Parents whose children are bun workspaces: their package.json
 * versions are also recorded in bun.lock, so discovery, the lock
 * stamp and the lock check all derive from this one list — adding a
 * workspace parent here covers its manifests and lock entries
 * together, never one without the other.
 */
const WORKSPACE_PARENTS = ['packages', 'plugins'] as const;

/** Every parent scanned for version manifests (`apps/*` are not bun workspaces). */
const MANIFEST_PARENTS = [...WORKSPACE_PARENTS, 'apps'] as const;

/** All version manifests under `root`, in stable stamp order. */
export function versionManifests(root: string): VersionManifest[] {
  const manifests: VersionManifest[] = [{ path: 'package.json', kind: 'json' }];
  for (const parent of MANIFEST_PARENTS) {
    manifests.push(...childManifests(root, parent, 'package.json', 'json'));
  }
  for (const parent of MANIFEST_PARENTS) {
    manifests.push(...childManifests(root, parent, 'Cargo.toml', 'cargo'));
  }
  manifests.push(...childManifests(root, 'apps', 'tauri.conf.json', 'json'));
  return manifests;
}

const WORKSPACE_MANIFEST = new RegExp(`^(?:${WORKSPACE_PARENTS.join('|')})/[^/]+/package\\.json$`);

/** Discovered manifests bun records as workspaces in bun.lock. */
export function workspaceManifestPaths(manifestPaths: string[]): string[] {
  return manifestPaths.filter((manifest) => WORKSPACE_MANIFEST.test(manifest));
}

export interface LockWorkspaceVersion {
  /** Workspace directory as recorded in bun.lock, e.g. `plugins/image`. */
  workspace: string;
  version: string;
}

/**
 * One bun.lock workspace entry: `"<parent>/<name>": { "name": …,
 * "version": … }`. Derived from WORKSPACE_PARENTS so the lock stamp
 * and check can never cover a narrower set than discovery.
 */
export const LOCK_WORKSPACE_VERSION = new RegExp(
  `"((?:${WORKSPACE_PARENTS.join('|')})/[^"]+)": (\\{\\s*\\n\\s*"name": "[^"]+",\\s*\\n\\s*"version": ")([^"]*)(")`,
  'g',
);

export function lockWorkspaceVersions(lock: string): LockWorkspaceVersion[] {
  return [...lock.matchAll(LOCK_WORKSPACE_VERSION)].map((entry) => ({
    workspace: entry[1] as string,
    version: entry[3] as string,
  }));
}

export function lockCountProblem(lockCount: number, manifestCount: number): string {
  const parents = WORKSPACE_PARENTS.map((parent) => `${parent}/*`).join(', ');
  return (
    `bun.lock records ${lockCount} workspace versions for ` +
    `${manifestCount} workspace manifests (${parents})`
  );
}
