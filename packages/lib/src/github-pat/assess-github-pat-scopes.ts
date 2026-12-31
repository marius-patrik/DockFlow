/**
 * Scope check for a pasted personal access token (PLAN row 57,
 * .agents/notes/requirements/github.md §1). GitHub has no user-token
 * API to list/create/revoke PATs, but the identity response does
 * report what a classic token carries (`x-oauth-scopes` header), so
 * connecting an under-scoped classic PAT is refused up front with
 * the missing scopes named instead of failing panel by panel later.
 * Fine-grained tokens (`github_pat_…`) carry per-repository
 * permissions that the scopes header does not report, so they are
 * accepted as unverifiable here and GitHub enforces their
 * permissions per request. The token itself is only inspected for
 * its prefix; it is never returned, logged or echoed.
 */
import { DOCKFLOW_PAT_SCOPES } from './dockflow-pat-scopes';

/**
 * Granted scopes that also satisfy a required scope (GitHub classic
 * scope hierarchy: `user` covers `read:user`/`user:email`,
 * `write:org`/`admin:org` cover `read:org`). Narrower scopes such
 * as `public_repo` or `read:project` never satisfy the wider
 * requirement.
 */
const SCOPE_SATISFIED_BY: Record<string, readonly string[]> = {
  'read:org': ['read:org', 'write:org', 'admin:org'],
  'read:user': ['read:user', 'user'],
  'user:email': ['user:email', 'user'],
};

export interface GithubPatScopeAssessment {
  kind: 'classic' | 'fine-grained';
  /** False for fine-grained tokens: permissions are not in the header. */
  verifiable: boolean;
  /** Scopes GitHub reported for the token, sorted, de-duplicated. */
  granted: string[];
  /** Required scopes the token does not carry, in canonical order. */
  missing: string[];
  /** True when the token may connect (complete, or unverifiable). */
  ok: boolean;
}

export function assessGithubPatScopes(
  token: string,
  grantedScopes: string | null,
): GithubPatScopeAssessment {
  const granted = [
    ...new Set(
      (grantedScopes ?? '')
        .split(',')
        .map((scope) => scope.trim())
        .filter(Boolean),
    ),
  ].sort();
  if (token.startsWith('github_pat_')) {
    return { kind: 'fine-grained', verifiable: false, granted, missing: [], ok: true };
  }
  const grantedSet = new Set(granted);
  const missing = DOCKFLOW_PAT_SCOPES.filter((required) => {
    const satisfiedBy = SCOPE_SATISFIED_BY[required] ?? [required];
    return !satisfiedBy.some((scope) => grantedSet.has(scope));
  });
  return { kind: 'classic', verifiable: true, granted, missing, ok: missing.length === 0 };
}
