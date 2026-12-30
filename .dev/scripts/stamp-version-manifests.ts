import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { versionManifests } from './version-manifests';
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
