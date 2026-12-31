/**
 * Every Dockflow version manifest, discovered from the tree so a new
 * package, plugin or app is stamped automatically: root plus
 * `packages/*`, `plugins/*` and `apps/*` package.json and Cargo.toml,
 * and every `apps/*` Tauri config. One scheme everywhere
 * (.agents/plans/commit-count-versioning.md): semver parts sum to the
 * total commit count. Stamping also rewrites the workspace versions
 * recorded in bun.lock, so a committed stamp keeps
 * `bun install --frozen-lockfile` green. `app-version.ts --write`
 * (promotion snapshot) and `release-version.ts --stamp` (CI checkout)
 * both stamp through here, so no manifest can drift onto its own
 * scheme.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export interface VersionManifest {
  /** Repo-relative path, forward slashes. */
  path: string;
  kind: 'json' | 'cargo';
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
function workspaceManifestPaths(manifestPaths: string[]): string[] {
  return manifestPaths.filter((manifest) => WORKSPACE_MANIFEST.test(manifest));
}

interface LockWorkspaceVersion {
  /** Workspace directory as recorded in bun.lock, e.g. `plugins/image`. */
  workspace: string;
  version: string;
}

/**
 * One bun.lock workspace entry: `"<parent>/<name>": { "name": …,
 * "version": … }`. Derived from WORKSPACE_PARENTS so the lock stamp
 * and check can never cover a narrower set than discovery.
 */
const LOCK_WORKSPACE_VERSION = new RegExp(
  `"((?:${WORKSPACE_PARENTS.join('|')})/[^"]+)": (\\{\\s*\\n\\s*"name": "[^"]+",\\s*\\n\\s*"version": ")([^"]*)(")`,
  'g',
);

function lockWorkspaceVersions(lock: string): LockWorkspaceVersion[] {
  return [...lock.matchAll(LOCK_WORKSPACE_VERSION)].map((entry) => ({
    workspace: entry[1] as string,
    version: entry[3] as string,
  }));
}

function lockCountProblem(lockCount: number, manifestCount: number): string {
  const parents = WORKSPACE_PARENTS.map((parent) => `${parent}/*`).join(', ');
  return (
    `bun.lock records ${lockCount} workspace versions for ` +
    `${manifestCount} workspace manifests (${parents})`
  );
}

const JSON_VERSION = /"version":\s*"([^"]*)"/;
const CARGO_VERSION = /^version = "([^"]*)"$/m;

function versionPattern(kind: VersionManifest['kind']): RegExp {
  return kind === 'json' ? JSON_VERSION : CARGO_VERSION;
}

/** The version one manifest currently carries; throws when absent. */
export function readManifestVersion(root: string, manifest: VersionManifest): string {
  const text = readFileSync(path.join(root, manifest.path), 'utf8');
  const match = versionPattern(manifest.kind).exec(text);
  if (!match) throw new Error(`no version field in ${manifest.path}`);
  return match[1] as string;
}

/** Every manifest's current version, keyed by repo-relative path. */
export function manifestVersions(root: string): Record<string, string> {
  return Object.fromEntries(
    versionManifests(root).map((manifest) => [manifest.path, readManifestVersion(root, manifest)]),
  );
}

/**
 * Stamp `version` into every manifest, preserving each file's
 * formatting. Returns the stamped paths. Throws naming the first
 * manifest with no version field, before writing anything, so a
 * stamp never lands half-applied.
 */
export function stampVersionManifests(root: string, version: string): string[] {
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`version to stamp must be semver x.y.z, got ${version}`);
  }
  const planned = versionManifests(root).map((manifest) => {
    const file = path.join(root, manifest.path);
    const text = readFileSync(file, 'utf8');
    const pattern = versionPattern(manifest.kind);
    if (!pattern.test(text)) throw new Error(`no version field to stamp in ${manifest.path}`);
    const replacement =
      manifest.kind === 'json' ? `"version": "${version}"` : `version = "${version}"`;
    return { manifest, file, next: text.replace(pattern, replacement) };
  });
  const lockFile = path.join(root, 'bun.lock');
  let lockNext: string | null = null;
  if (existsSync(lockFile)) {
    const lock = readFileSync(lockFile, 'utf8');
    // Refuse before writing anything when bun.lock and the discovered
    // workspace manifests disagree in count (a workspace added or
    // removed without `bun install`): stamping only the entries the
    // lock happens to record would leave the rest silently unstamped.
    const lockVersions = lockWorkspaceVersions(lock);
    const workspaceManifests = workspaceManifestPaths(planned.map(({ manifest }) => manifest.path));
    if (lockVersions.length !== workspaceManifests.length) {
      throw new Error(
        `${lockCountProblem(lockVersions.length, workspaceManifests.length)}; ` +
          'run bun install so bun.lock records every workspace, then stamp again',
      );
    }
    lockNext = lock.replace(LOCK_WORKSPACE_VERSION, `"$1": $2${version}$4`);
  }
  for (const { file, next } of planned) writeFileSync(file, next);
  if (lockNext !== null) writeFileSync(lockFile, lockNext);
  const stamped = planned.map(({ manifest }) => manifest.path);
  if (lockNext !== null) stamped.push('bun.lock');
  return stamped;
}

export interface VersionManifestCheck {
  /** The unified version, or null when manifests disagree / are invalid. */
  version: string | null;
  /** Every manifest's current version, keyed by repo-relative path. */
  versions: Record<string, string>;
  /** Named problems; empty means the gate passes. */
  problems: string[];
}

/**
 * The version gate: every manifest carries the SAME version, and that
 * version is the one scheme — semver whose parts sum to the commit
 * count. Equality alone is not enough: a tree uniformly stamped with
 * the pre-unification release scheme (`0.0.<count>`) or with junk
 * would pass an equality check while shipping a version the Tauri
 * updater orders below every `0.1.<count>` bundle, so the legacy
 * `0.0.x` shape and non-semver values are named problems here.
 * bun.lock workspace versions must match too, or a frozen install
 * breaks on the stamped tree.
 */
export function checkVersionManifests(root: string): VersionManifestCheck {
  const versions = manifestVersions(root);
  const problems: string[] = [];
  const rootVersion = versions['package.json'] as string;
  for (const [manifest, version] of Object.entries(versions)) {
    if (version !== rootVersion) {
      problems.push(`${manifest} carries ${version}, root package.json carries ${rootVersion}`);
    }
  }
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(rootVersion);
  if (!match) {
    problems.push(
      `version ${rootVersion} is not semver x.y.z (parts must sum to the commit count)`,
    );
  } else if (match[1] === '0' && match[2] === '0') {
    problems.push(
      `version ${rootVersion} is the pre-unification 0.0.<count> release scheme; ` +
        'stamp the semver-sum scheme (bun run version:stamp)',
    );
  } else if (Number(match[1]) + Number(match[2]) + Number(match[3]) <= 0) {
    problems.push(`version ${rootVersion} parts sum to no commit count`);
  }
  const lockFile = path.join(root, 'bun.lock');
  if (existsSync(lockFile)) {
    const lockVersions = lockWorkspaceVersions(readFileSync(lockFile, 'utf8'));
    const workspaceManifests = workspaceManifestPaths(Object.keys(versions));
    if (lockVersions.length !== workspaceManifests.length) {
      problems.push(lockCountProblem(lockVersions.length, workspaceManifests.length));
    }
    for (const { workspace, version } of lockVersions) {
      if (version !== rootVersion) {
        problems.push(`bun.lock workspace ${workspace} version ${version} != ${rootVersion}`);
      }
    }
  }
  return { version: problems.length === 0 ? rootVersion : null, versions, problems };
}
