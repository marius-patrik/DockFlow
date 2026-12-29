/**
 * Commit-count version (.agents/notes/plans/commit-count-versioning.md):
 * `MAJOR.MINOR.<total git commit count>`, never resetting.
 *
 *   bun .dev/scripts/app-version.ts           print the current version
 *   bun .dev/scripts/app-version.ts --write   stamp package.json +
 *                                        apps/native/tauri.conf.json
 *
 * The stamp is the release/promotion snapshot for packaged builds
 * without a .git directory; the live client/server always derive the
 * exact count at start, so a stamp lagging by the stamp commit itself
 * is expected and harmless. Run --write on promotion dev -> main.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { versionForCommitCount } from '../../packages/client/src/lib/help/version-for-commit-count';

const root = path.resolve(import.meta.dir, '../..');

export function readCommitCount(cwd: string = root): number | null {
  const override = Number(process.env.DOCKFLOW_COMMIT_COUNT);
  if (Number.isFinite(override) && override > 0) return Math.floor(override);
  try {
    const count = Number(
      execFileSync('git', ['rev-list', '--count', 'HEAD'], {
        cwd,
        encoding: 'utf8',
        timeout: 10000,
      }).trim(),
    );
    return Number.isFinite(count) && count > 0 ? count : null;
  } catch {
    return null;
  }
}

export function currentAppVersion(cwd: string = root): string {
  const pkg = JSON.parse(readFileSync(path.join(cwd, 'package.json'), 'utf8')) as {
    version: string;
  };
  const count = readCommitCount(cwd);
  return count === null ? pkg.version : versionForCommitCount(pkg.version, count);
}

function stamp(file: string, version: string): void {
  const text = readFileSync(file, 'utf8');
  const next = text.replace(/"version":\s*"[^"]*"/, `"version": "${version}"`);
  if (next === text) throw new Error(`no version field stamped in ${file}`);
  writeFileSync(file, next);
}

if (import.meta.main) {
  const version = currentAppVersion();
  if (process.argv.includes('--write')) {
    stamp(path.join(root, 'package.json'), version);
    stamp(path.join(root, 'apps/native/tauri.conf.json'), version);
    console.log(`stamped ${version} into package.json + apps/native/tauri.conf.json`);
  } else {
    console.log(version);
  }
}
