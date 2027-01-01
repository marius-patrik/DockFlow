/**
 * Every Dockflow version manifest, discovered from the canonical
 * definitions so a new package, plugin or app is stamped
 * automatically (issue #1730): root package.json, every workspace
 * declared in the root `workspaces` array (the workspace registry,
 * .dev/scripts/workspace-registry.ts — never a hand list of parent
 * directories here), and every `apps/*` package.json, Cargo.toml
 * and Tauri config, plus Cargo.toml in any workspace. One scheme
 * everywhere (.agents/requirements/commit-count-versioning.md): 0.1.<build>, patch is the
 * total commit count. Stamping also rewrites the
 * workspace versions recorded in bun.lock, so a committed stamp
 * keeps `bun install --frozen-lockfile` green. `app-version.ts
 * --write` (promotion snapshot) and `release-version.ts --stamp-version`
 * (CI checkout) both stamp through here, so no manifest can drift
 * onto its own scheme.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseWorkspaces } from './workspace-registry';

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

/**
 * Workspace membership for `root`, from its root package.json
 * `workspaces` array — the one canonical definition. A tree that
 * declares no workspaces has none; membership is never guessed
 * from directory names.
 */
export function workspaceDirs(root: string): string[] {
  const rootPackage = path.join(root, 'package.json');
  if (!existsSync(rootPackage)) return [];
  const parsed = JSON.parse(readFileSync(rootPackage, 'utf8')) as { workspaces?: unknown };
  if (parsed.workspaces === undefined) return [];
  return parseWorkspaces(readFileSync(rootPackage, 'utf8'));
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

function manifestIfPresent(
  root: string,
  relative: string,
  kind: VersionManifest['kind'],
): VersionManifest[] {
  return existsSync(path.join(root, relative)) ? [{ path: relative, kind }] : [];
}

/** All version manifests under `root`, in stable stamp order. */
export function versionManifests(root: string): VersionManifest[] {
  const workspaces = workspaceDirs(root);
  const manifests: VersionManifest[] = [{ path: 'package.json', kind: 'json' }];
  for (const workspace of workspaces) {
    manifests.push(...manifestIfPresent(root, `${workspace}/package.json`, 'json'));
  }
  manifests.push(...childManifests(root, 'apps', 'package.json', 'json'));
  for (const workspace of workspaces) {
    manifests.push(...manifestIfPresent(root, `${workspace}/Cargo.toml`, 'cargo'));
  }
  manifests.push(...childManifests(root, 'apps', 'Cargo.toml', 'cargo'));
  manifests.push(...childManifests(root, 'apps', 'tauri.conf.json', 'json'));
  return manifests;
}

/** Discovered manifests bun records as workspaces in bun.lock. */
export function workspaceManifestPaths(root: string, manifestPaths: string[]): string[] {
  const workspaceManifests = new Set(
    workspaceDirs(root).map((workspace) => `${workspace}/package.json`),
  );
  return manifestPaths.filter((manifest) => workspaceManifests.has(manifest));
}

export interface LockWorkspaceVersion {
  /** Workspace directory as recorded in bun.lock, e.g. `plugins/image`. */
  workspace: string;
  version: string;
}

/**
 * One bun.lock workspace entry: `"<workspace>": { "name": …,
 * "version": … }`. The workspace path is whatever bun recorded —
 * membership comes from the root `workspaces` array and the count
 * check against it, never from a parent-directory list here.
 */
export const LOCK_WORKSPACE_VERSION =
  /"([^"]+\/[^"]+)": (\{\s*\n\s*"name": "[^"]+",\s*\n\s*"version": ")([^"]*)(")/g;

export function lockWorkspaceVersions(lock: string): LockWorkspaceVersion[] {
  return [...lock.matchAll(LOCK_WORKSPACE_VERSION)].map((entry) => ({
    workspace: entry[1] as string,
    version: entry[3] as string,
  }));
}

export function lockCountProblem(lockCount: number, manifestCount: number): string {
  return (
    `bun.lock records ${lockCount} workspace versions for ` +
    `${manifestCount} workspace manifests (root package.json workspaces)`
  );
}
