/**
 * Commit-count version (.agents/plans/commit-count-versioning.md):
 * semver parts sum to the total git commit count, never resetting
 * (commit 6347 can be `3.6340.4`). Major increments on `main`
 * promotion; dev merges increment minor or patch by PR tag; the base
 * version in the root package.json carries the chosen major/minor and
 * patch is the remainder.
 *
 *   bun .dev/scripts/app-version.ts           print the current version
 *   bun .dev/scripts/app-version.ts --write   stamp every manifest
 *                                        (version-manifests.ts)
 *   bun .dev/scripts/app-version.ts --check   gate: every manifest
 *                                        carries the one semver-sum
 *                                        version; exit 1 naming drift
 *
 * The stamp is the release/promotion snapshot for packaged builds
 * without a .git directory; the live client/server always derive the
 * exact count at start, so a stamp lagging by the stamp commit itself
 * is expected and harmless. Run --write on promotion dev -> main.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { deriveAppVersion } from '../../packages/server/src/derive-app-version';
import { checkVersionManifests, stampVersionManifests } from './version-manifests';

const root = path.resolve(import.meta.dir, '../..');

export function currentAppVersion(cwd: string = root): string {
  const pkg = JSON.parse(readFileSync(path.join(cwd, 'package.json'), 'utf8')) as {
    version: string;
  };
  return deriveAppVersion({ baseVersion: pkg.version, cwd });
}

if (import.meta.main) {
  if (process.argv.includes('--check')) {
    const check = checkVersionManifests(root);
    if (check.problems.length > 0) {
      for (const problem of check.problems) console.error(`version check: ${problem}`);
      process.exit(1);
    }
    console.log(
      `version check ok: ${Object.keys(check.versions).length} manifests at ${check.version}`,
    );
    process.exit(0);
  }
  const version = currentAppVersion();
  if (process.argv.includes('--write')) {
    const stamped = stampVersionManifests(root, version);
    console.log(`stamped ${version} into ${stamped.join(', ')}`);
  } else {
    console.log(version);
  }
}
