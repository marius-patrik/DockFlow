import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { VersionManifest } from './version-manifests';
import { versionPattern } from './version-manifests-version-pattern';

/** The version one manifest currently carries; throws when absent. */
export function readManifestVersion(root: string, manifest: VersionManifest): string {
  const text = readFileSync(path.join(root, manifest.path), 'utf8');
  const match = versionPattern(manifest.kind).exec(text);
  if (!match) throw new Error(`no version field in ${manifest.path}`);
  return match[1] as string;
}
