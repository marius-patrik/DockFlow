import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { manifestVersions } from './manifest-versions';
import {
  lockCountProblem,
  lockWorkspaceVersions,
  type VersionManifestCheck,
  workspaceManifestPaths,
} from './version-manifests';

/**
 * The version gate: every manifest carries the SAME version, and that
 * version is the one canonical scheme — `<major>.<minor>.<build>`
 * with a positive build number. Equality alone is not enough: a tree
 * uniformly stamped with the pre-unification release scheme
 * (`0.0.<count>`), with the shallow-checkout stamp `0.1.0` (issue
 * #1905) or with junk would pass an equality check while shipping a
 * version the Tauri updater orders below every real bundle, so those
 * shapes and non-semver values are named problems here.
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
    problems.push(`version ${rootVersion} is not semver x.y.z (patch must be the build number)`);
  } else if (match[1] === '0' && match[2] === '0') {
    problems.push(
      `version ${rootVersion} is the pre-unification 0.0.<count> release scheme; ` +
        'stamp the canonical scheme (bun run version:stamp)',
    );
  } else if (Number(match[3]) <= 0) {
    problems.push(
      `version ${rootVersion} carries no build number (shallow-checkout stamp?); ` +
        'stamp the canonical version (bun run version:stamp)',
    );
  }
  const lockFile = path.join(root, 'bun.lock');
  if (existsSync(lockFile)) {
    const lockVersions = lockWorkspaceVersions(readFileSync(lockFile, 'utf8'));
    const workspaceManifests = workspaceManifestPaths(root, Object.keys(versions));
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
