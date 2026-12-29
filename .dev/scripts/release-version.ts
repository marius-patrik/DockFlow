/**
 * Release version = commit count (2026-12-27: always adds up,
 * never resets — no semver). Tag/human form `v<count>`; bundle form
 * `0.0.<count>` for Tauri/macOS/MSI numeric-version requirements.
 * Contract: .agents/notes/plans/release-assets.md.
 *
 * Usage:
 *   bun .dev/scripts/release-version.ts             print count/version/tag/sha
 *   bun .dev/scripts/release-version.ts --stamp     also stamp 0.0.<count> into
 *                                              package.json, tauri.conf.json,
 *                                              Cargo.toml (CI checkout only)
 *   bun .dev/scripts/release-version.ts --github-output
 *                                              append outputs to $GITHUB_OUTPUT
 *   bun .dev/scripts/release-version.ts --check-tag v2348
 *                                              fail unless tag == v<count>
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export interface ReleaseVersion {
  commitCount: number;
  /** Bundle version `0.0.<count>` (numeric x.y.z, monotonic). */
  version: string;
  /** Tag/human version `v<count>`. */
  tag: string;
}

export function releaseVersionFromCommitCount(commitCount: number): ReleaseVersion {
  if (!Number.isInteger(commitCount) || commitCount <= 0) {
    throw new Error(`commit count must be a positive integer, got ${commitCount}`);
  }
  // Windows MSI caps the third version field at 65535.
  if (commitCount > 65535) {
    throw new Error(`commit count ${commitCount} exceeds the MSI version field cap (65535)`);
  }
  return { commitCount, version: `0.0.${commitCount}`, tag: `v${commitCount}` };
}

export function parseReleaseTag(tag: string): number | null {
  const match = /^v([0-9]+)$/.exec(tag.trim());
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

function stampJsonVersion(file: string, version: string): void {
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  parsed.version = version;
  writeFileSync(file, `${JSON.stringify(parsed, null, 2)}\n`);
}

function stamp(release: ReleaseVersion): void {
  stampJsonVersion(path.join(root, 'package.json'), release.version);
  stampJsonVersion(path.join(root, 'apps/native/tauri.conf.json'), release.version);
  const cargoToml = path.join(root, 'apps/native/Cargo.toml');
  const cargo = readFileSync(cargoToml, 'utf8');
  const stamped = cargo.replace(/^version = "[^"]*"$/m, `version = "${release.version}"`);
  if (stamped === cargo) throw new Error('no version line found in apps/native/Cargo.toml');
  writeFileSync(cargoToml, stamped);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const release = releaseVersionFromCommitCount(Number(git(['rev-list', '--count', 'HEAD'])));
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
  if (args.includes('--stamp')) stamp(release);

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
