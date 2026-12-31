import { readManifestVersion } from './read-manifest-version';
import { versionManifests } from './version-manifests';

/** Every manifest's current version, keyed by repo-relative path. */
export function manifestVersions(root: string): Record<string, string> {
  return Object.fromEntries(
    versionManifests(root).map((manifest) => [manifest.path, readManifestVersion(root, manifest)]),
  );
}
