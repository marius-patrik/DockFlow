import { CARGO_VERSION, JSON_VERSION, type VersionManifest } from './version-manifests';

export function versionPattern(kind: VersionManifest['kind']): RegExp {
  return kind === 'json' ? JSON_VERSION : CARGO_VERSION;
}
