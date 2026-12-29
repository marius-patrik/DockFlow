import { execFileSync } from 'node:child_process';
import { APP_VERSION } from '@dockflow/client/lib/help/app-version';
import { versionForCommitCount } from '@dockflow/client/lib/help/version-for-commit-count';
import packageJson from '../../../package.json';

/**
 * Server-side app version: derived live from the git commit count at
 * first use (.agents/notes/plans/commit-count-versioning.md), so ACP/LSP/MCP
 * client identities report the exact commit the server runs from.
 * Deployments without a .git directory fall back to the stamped
 * package.json version. `DOCKFLOW_COMMIT_COUNT` overrides for packaged
 * builds that know their count.
 */
let cached: string | null = null;

export function serverAppVersion(): string {
  if (cached) return cached;
  const override = Number(process.env.DOCKFLOW_COMMIT_COUNT);
  if (Number.isFinite(override) && override > 0) {
    cached = versionForCommitCount(packageJson.version, override);
    return cached;
  }
  try {
    const count = Number(
      execFileSync('git', ['rev-list', '--count', 'HEAD'], {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 5000,
      }).trim(),
    );
    cached =
      Number.isFinite(count) && count > 0
        ? versionForCommitCount(packageJson.version, count)
        : APP_VERSION;
  } catch {
    cached = APP_VERSION;
  }
  return cached;
}
