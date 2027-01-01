/**
 * Release version: the one Dockflow scheme (issue #1900) —
 * `0.1.<build>`, build = total commit count, identical everywhere:
 * GitHub tag `v0.1.<build>` (dev `v0.1.<build>-dev`), release title,
 * asset names, package/Tauri/installer, updater + host manifests and
 * the in-client display. Bare `v<build>` is a defect. The base
 * version in root package.json carries the chosen major/minor.
 * Contract: .agents/requirements/release-assets.md; asset classes:
 * .dev/scripts/release-asset-matrix.ts.
 *
 * Usage:
 *   bun .dev/scripts/release-version.ts             print count/version/tag/sha
 *   bun .dev/scripts/release-version.ts --stamp     also stamp the version
 *                                              into every manifest
 *                                              (version-manifests.ts,
 *                                              CI checkout only)
 *   bun .dev/scripts/release-version.ts --github-output
 *                                              append outputs to $GITHUB_OUTPUT
 *   bun .dev/scripts/release-version.ts --check-tag v0.1.7915
 *                                              fail unless tag == v<version>
 */
import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readCommitCount } from '../../packages/server/src/read-commit-count';
import { parseReleaseTag } from './parse-release-tag';
import { releaseVersionFromCommitCount } from './release-version-from-commit-count';
import { stampVersionManifests } from './stamp-version-manifests';

function git(args: string[]): string {
  const proc = Bun.spawnSync(['git', ...args], { cwd: root });
  if (proc.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${proc.stderr.toString().trim()}`);
  }
  return proc.stdout.toString().trim();
}

export interface ReleaseVersion {
  commitCount: number;
  /** Canonical `0.1.<build>` (e.g. `0.1.7915`). */
  version: string;
  /** Tag `v0.1.<build>` (dev: `v0.1.<build>-dev`). */
  tag: string;
}

const root = path.resolve(import.meta.dir, '../..');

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
