import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { manifestVersions } from './manifest-versions';
import type { VersionManifestCheck } from './version-manifests';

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
