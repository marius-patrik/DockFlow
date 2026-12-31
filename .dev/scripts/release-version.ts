/**
 * Release version: the one Dockflow scheme
 * (.agents/plans/commit-count-versioning.md) — semver parts sum
 * to the total commit count, only adding, never resetting (commit
 * 6347 can be `3.6340.4`); major increments on `main` promotion, dev
 * merges choose minor or patch by PR tag. The base version in the
 * root package.json carries the chosen major/minor. Tag/human form
 * stays `v<count>`: it names the same count the version's parts sum
 * to, and release asset URLs already carry it.
 * Contract: .agents/requirements/release-assets.md.
 *
 * Usage:
 *   bun .dev/scripts/release-version.ts             print count/version/tag/sha
 *   bun .dev/scripts/release-version.ts --stamp     also stamp the version
 *                                              into every manifest
 *                                              (version-manifests.ts,
 *                                              CI checkout only)
 *   bun .dev/scripts/release-version.ts --github-output
 *                                              append outputs to $GITHUB_OUTPUT
 *   bun .dev/scripts/release-version.ts --check-tag v2348
 *                                              fail unless tag == v<count>
 *
 * The stamped version is what the Tauri updater compares
 * (latest.json `version` against the installed bundle version), so
 * it must be the same scheme the bundle was stamped with: semver
 * order then matches commit order — patch increments per commit, a
 * minor/major increment outranks any patch remainder.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { versionForCommitCount } from '../../packages/client/src/lib/help/version-for-commit-count';
import { readCommitCount } from '../../packages/server/src/read-commit-count';
import { stampVersionManifests } from './version-manifests';

export interface ReleaseVersion {
  commitCount: number;
  /** Semver whose parts sum to `commitCount` (e.g. `0.1.2347`). */
  version: string;
  /** Tag/human version `v<count>`. */
  tag: string;
}

export function releaseVersionFromCommitCount(
  commitCount: number,
  baseVersion: string,
  channel: 'stable' | 'dev' = 'stable',
): ReleaseVersion {
  if (!Number.isInteger(commitCount) || commitCount <= 0) {
    throw new Error(`commit count must be a positive integer, got ${commitCount}`);
  }
  const version = versionForCommitCount(baseVersion, commitCount);
  // Windows MSI caps the third version field at 65535; patch is the
  // remainder, so it is the field that grows with the commit count.
  const patch = Number(version.split('.')[2]);
  if (patch > 65535) {
    throw new Error(
      `version ${version} patch exceeds the MSI version field cap (65535); ` +
        'increment major/minor so the remainder drops',
    );
  }
  return {
    commitCount,
    version,
    tag: channel === 'dev' ? `v${commitCount}-dev` : `v${commitCount}`,
  };
}

export function parseReleaseTag(tag: string): number | null {
  const match = /^v([0-9]+)(?:-dev)?$/.exec(tag.trim());
  return match ? Number(match[1]) : null;
}

const root = path.resolve(import.meta.dir, '../..');

function git(args: string[]): string {
  const proc = Bun.spawnSync(['git', ...args], { cwd: root });
  if (proc.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${proc.stderr.toString().trim()}`);
  }
  return proc.stdout.toString().trim();
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const baseVersion = (
    JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string }
  ).version;
  const channel = args.includes('--dev') ? 'dev' : 'stable';
  // The shared count derivation, strict: a release refuses when the
  // checkout count is unreadable, and DOCKFLOW_COMMIT_COUNT never
  // overrides it — the tag must name this checkout's real count.
  const commitCount = readCommitCount(root);
  if (commitCount === null) {
    throw new Error(`git rev-list --count HEAD failed in ${root}; a release needs the real count`);
  }
  const release = releaseVersionFromCommitCount(commitCount, baseVersion, channel);
  const sha = git(['rev-parse', 'HEAD']);

  const checkTagAt = args.indexOf('--check-tag');
  if (checkTagAt !== -1) {
    const tag = args[checkTagAt + 1] ?? '';
    if (parseReleaseTag(tag) !== release.commitCount || tag !== release.tag) {
      console.error(
        `release-version: tag ${tag || '(missing)'} does not match commit count ${release.tag}`,
      );
      process.exit(1);
    }
  }
  if (args.includes('--stamp')) stampVersionManifests(root, release.version);

  const outputs = {
    count: String(release.commitCount),
    version: release.version,
    tag: release.tag,
    sha,
  };
  for (const [key, value] of Object.entries(outputs)) console.log(`${key}=${value}`);
  if (args.includes('--github-output')) {
    const file = process.env.GITHUB_OUTPUT;
    if (!file) throw new Error('--github-output needs $GITHUB_OUTPUT');
    appendFileSync(
      file,
      `${Object.entries(outputs)
        .map(([key, value]) => `${key}=${value}`)
        .join('\n')}\n`,
    );
  }
}
