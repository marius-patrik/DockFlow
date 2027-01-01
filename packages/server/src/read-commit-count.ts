import { execFileSync } from 'node:child_process';

/**
 * Total commit count of the checkout at `cwd`
 * (.agents/requirements/commit-count-versioning.md), or null when git or the
 * checkout is unavailable (packaged source without a .git directory).
 * The one `git rev-list --count HEAD` derivation: rsbuild, the server
 * and the .dev version scripts all read the count through here, so
 * the displayed, served and stamped versions can never be derived
 * from different counts. Failure policy stays with the caller —
 * derivation falls back, release tooling refuses.
 */
export function readCommitCount(cwd: string, timeoutMs = 10000): number | null {
  try {
    const count = Number(
      execFileSync('git', ['rev-list', '--count', 'HEAD'], {
        cwd,
        encoding: 'utf8',
        timeout: timeoutMs,
      }).trim(),
    );
    return Number.isFinite(count) && count > 0 ? Math.floor(count) : null;
  } catch {
    // No git binary or no .git at cwd: the caller decides between the
    // stamped-version fallback and refusing, so this stays null.
    return null;
  }
}
