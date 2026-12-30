/**
 * Every Dockflow version manifest, discovered from the tree so a new
 * package or app is stamped automatically: root, `packages/*` and
 * `apps/*` package.json, `packages/*` and `apps/*` Cargo.toml, and
 * every `apps/*` Tauri config. One
 * scheme everywhere (.agents/notes/plans/commit-count-versioning.md):
 * semver parts sum to the total commit count. Stamping also rewrites
 * the workspace versions recorded in bun.lock, so a committed stamp
 * keeps `bun install --frozen-lockfile` green. `app-version.ts
 * --write` (promotion snapshot) and `release-version.ts --stamp`
 * (CI checkout) both stamp through here, so no manifest can drift
 * onto its own scheme.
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

/** All version manifests under `root`, in stable stamp order. */
export function versionManifests(root: string): VersionManifest[] {
  const manifests: VersionManifest[] = [{ path: 'package.json', kind: 'json' }];
  manifests.push(...childManifests(root, 'packages', 'package.json', 'json'));
  manifests.push(...childManifests(root, 'apps', 'package.json', 'json'));
  manifests.push(...childManifests(root, 'packages', 'Cargo.toml', 'cargo'));
  manifests.push(...childManifests(root, 'apps', 'Cargo.toml', 'cargo'));
  manifests.push(...childManifests(root, 'apps', 'tauri.conf.json', 'json'));
  return manifests;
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
    lockNext = lock.replace(
      /("packages\/[^"]+": \{\s*\n\s*"name": "[^"]+",\s*\n\s*"version": ")[^"]*(")/g,
      `$1${version}$2`,
    );
    if (lockNext === lock && !lock.includes(`"version": "${version}"`)) {
      throw new Error('no workspace version entries found in bun.lock');
    }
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
    const lock = readFileSync(lockFile, 'utf8');
    const lockVersions = [
      ...lock.matchAll(
        /"packages\/[^"]+": \{\s*\n\s*"name": "[^"]+",\s*\n\s*"version": "([^"]*)"/g,
      ),
    ].map((entry) => entry[1] as string);
    const workspaceManifests = Object.keys(versions).filter((manifest) =>
      /^packages\/[^/]+\/package\.json$/.test(manifest),
    );
    if (lockVersions.length !== workspaceManifests.length) {
      problems.push(
        `bun.lock records ${lockVersions.length} workspace versions for ` +
          `${workspaceManifests.length} packages/* manifests`,
      );
    }
    for (const lockVersion of lockVersions) {
      if (lockVersion !== rootVersion) {
        problems.push(`bun.lock workspace version ${lockVersion} != ${rootVersion}`);
      }
    }
  }
  return { version: problems.length === 0 ? rootVersion : null, versions, problems };
}
