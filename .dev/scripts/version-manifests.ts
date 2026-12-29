/**
 * Every Dockflow version manifest, discovered from the tree so a new
 * package or app is stamped automatically: root + `packages/*`
 * package.json, `apps/*` Cargo.toml, and the Tauri config. One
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
  manifests.push(...childManifests(root, 'apps', 'Cargo.toml', 'cargo'));
  if (existsSync(path.join(root, 'apps/native/tauri.conf.json'))) {
    manifests.push({ path: 'apps/native/tauri.conf.json', kind: 'json' });
  }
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
