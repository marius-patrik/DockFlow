import type { CommitOpKind } from '@dockflow/lib/github-commit-ops';
import { shortSha } from '@dockflow/lib/short-sha';
import { slugifySubject } from '@dockflow/lib/slugify-subject';

/**
 * Head branch for the operation PR, e.g.
 * `revert-1a2b3c4-fix-login-redirect` / `cherry-pick-1a2b3c4-…`.
 * `suffix` disambiguates when that branch already exists remotely.
 */
export function branchNameForCommitOp(
  kind: CommitOpKind,
  sha: string,
  subject: string,
  suffix?: string,
): string {
  const base = `${kind}-${shortSha(sha)}-${slugifySubject(subject)}`;
  return suffix ? `${base}-${suffix}` : base;
}
