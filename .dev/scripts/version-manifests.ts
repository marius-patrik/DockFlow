/**
 * Every Dockflow version manifest, discovered from the tree so a new
 * package or app is stamped automatically: root, `packages/*` and
 * `apps/*` package.json, `packages/*` and `apps/*` Cargo.toml, and
 * every `apps/*` Tauri config. One
 * scheme everywhere (.agents/plans/commit-count-versioning.md):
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
