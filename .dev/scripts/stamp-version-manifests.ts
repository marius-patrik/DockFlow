import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  LOCK_WORKSPACE_VERSION,
  lockCountProblem,
  lockWorkspaceVersions,
  versionManifests,
  workspaceManifestPaths,
} from './version-manifests';
import { versionPattern } from './version-manifests-version-pattern';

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
    const workspaceManifests = workspaceManifestPaths(
      root,
      planned.map(({ manifest }) => manifest.path),
    );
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
