import path from 'node:path';
import { checkVersionManifests } from './check-version-manifests';
import { currentAppVersion } from './current-app-version';
import { stampVersionManifests } from './stamp-version-manifests';

export const root = path.resolve(import.meta.dir, '../..');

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
