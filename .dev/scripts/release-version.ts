import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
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
  /** Semver whose parts sum to `commitCount` (e.g. `0.1.2347`). */
  version: string;
  /** Tag/human version `v<count>`. */
  tag: string;
}

const root = path.resolve(import.meta.dir, '../..');

if (import.meta.main) {
  const args = process.argv.slice(2);
  const baseVersion = (
    JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string }
  ).version;
  const release = releaseVersionFromCommitCount(
    Number(git(['rev-list', '--count', 'HEAD'])),
    baseVersion,
  );
  const sha = git(['rev-parse', 'HEAD']);

  const checkTagAt = args.indexOf('--check-tag');
  if (checkTagAt !== -1) {
    const tag = args[checkTagAt + 1] ?? '';
    if (parseReleaseTag(tag) !== release.commitCount) {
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
