/**
 * Release version: the one Dockflow scheme
 * (.agents/requirements/commit-count-versioning.md) — the build number is
 * the total git commit count and the version is
 * `<major>.<minor>.<build>` exactly (build 7915 is `0.1.7915`
 * everywhere: GitHub tag `v0.1.7915-dev`, release name, asset names,
 * installer bundle, updater manifest, in-client display). The base
 * version in the root package.json carries the chosen major/minor.
 * Contract: .agents/requirements/release-assets.md.
 *
 * Usage:
 *   bun .dev/scripts/release-version.ts             print count/version/tag/sha
 *   bun .dev/scripts/release-version.ts --stamp     also stamp the version
 *                                              into every manifest
 *                                              (version-manifests.ts,
 *                                              full-history checkout only)
 *   bun .dev/scripts/release-version.ts --stamp-version 0.1.7915
 *                                              stamp this exact version,
 *                                              no git count read (build
 *                                              jobs shallow-checkout and
 *                                              consume the version job's
 *                                              canonical version)
 *   bun .dev/scripts/release-version.ts --github-output
 *                                              append outputs to $GITHUB_OUTPUT
 *   bun .dev/scripts/release-version.ts --check-tag v0.1.7915-dev
 *                                              fail unless tag == v<version>[-dev]
 *
 * The stamped version is what the Tauri updater compares
 * (latest.json `version` against the installed bundle version), so
 * bundle, manifest and tag must all carry the identical version;
 * deriving it twice (once full-history, once shallow) stamped
 * `0.1.0` bundles under a `0.1.<build>` manifest and the update was
 * offered forever (issue #1905). The version is computed once, in
 * the full-history version job, and consumed everywhere else.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readCommitCount } from '../../packages/server/src/read-commit-count';
import { assertFullHistory } from './assert-full-history';
import { explicitReleaseVersion } from './explicit-release-version';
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
  /** Canonical version `<major>.<minor>.<build>` (e.g. `0.1.7915`). */
  version: string;
  /** GitHub tag `v<version>`, plus `-dev` on the dev channel. */
  tag: string;
}

const root = path.resolve(import.meta.dir, '../..');

if (import.meta.main) {
  const args = process.argv.slice(2);
  const baseVersion = (
    JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string }
  ).version;
  const channel = args.includes('--dev') ? 'dev' : 'stable';
  const stampVersionAt = args.indexOf('--stamp-version');
  let release: ReleaseVersion;
  if (stampVersionAt !== -1) {
    // Canonical version from the version job: validated, never
    // re-derived from this (shallow) checkout's history.
    release = explicitReleaseVersion(args[stampVersionAt + 1] ?? '', baseVersion, channel);
  } else {
    // The shared count derivation, strict: a release refuses when the
    // checkout is shallow or the count is unreadable, and
    // DOCKFLOW_COMMIT_COUNT never overrides it — the tag must name
    // this checkout's real build number.
    assertFullHistory(git(['rev-parse', '--is-shallow-repository']) === 'true');
    const commitCount = readCommitCount(root);
    if (commitCount === null) {
      throw new Error(
        `git rev-list --count HEAD failed in ${root}; a release needs the real count`,
      );
    }
    release = releaseVersionFromCommitCount(commitCount, baseVersion, channel);
  }
  const sha = git(['rev-parse', 'HEAD']);

  const checkTagAt = args.indexOf('--check-tag');
  if (checkTagAt !== -1) {
    const tag = args[checkTagAt + 1] ?? '';
    if (parseReleaseTag(tag) !== release.commitCount || tag !== release.tag) {
      console.error(
        `release-version: tag ${tag || '(missing)'} does not match canonical tag ${release.tag}`,
      );
      process.exit(1);
    }
  }
  if (args.includes('--stamp') || stampVersionAt !== -1) {
    stampVersionManifests(root, release.version);
  }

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
