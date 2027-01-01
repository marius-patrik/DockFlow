import { versionForCommitCount } from '@dockflow/client/lib/help/version-for-commit-count';
import { readCommitCount } from './read-commit-count';

export interface DeriveAppVersionOptions {
  /** Stamped base version carrying the chosen major/minor. */
  baseVersion: string;
  /** Checkout the commit count is read from. */
  cwd: string;
  /** Version used when no count can be derived; defaults to `baseVersion`. */
  fallback?: string;
  /** Git timeout; the server passes a shorter one than build tooling. */
  timeoutMs?: number;
}

/**
 * The live app version (.agents/requirements/commit-count-versioning.md):
 * semver parts sum to the total commit count, derived at start so it
 * always equals the commit actually running. `DOCKFLOW_COMMIT_COUNT`
 * overrides the count for packaged builds that know it; with neither
 * override nor a readable checkout the stamped fallback stands. This
 * is the single derivation rsbuild (client injection), the server
 * (ACP/LSP/MCP identities) and the .dev version scripts share.
 */
export function deriveAppVersion(options: DeriveAppVersionOptions): string {
  const override = Number(process.env.DOCKFLOW_COMMIT_COUNT);
  const count =
    Number.isFinite(override) && override > 0
      ? Math.floor(override)
      : readCommitCount(options.cwd, options.timeoutMs);
  return count === null
    ? (options.fallback ?? options.baseVersion)
    : versionForCommitCount(options.baseVersion, count);
}
