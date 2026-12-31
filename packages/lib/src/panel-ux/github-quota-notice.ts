export type GitHubQuotaName = 'core' | 'search' | 'graphql';

export interface GitHubQuota {
  limit: number;
  remaining: number;
  resetAt: string;
}

export interface GitHubQuotaNotice {
  /** Exhausted quotas, soonest reset first. */
  exhausted: GitHubQuotaName[];
  /** ISO time the last exhausted quota resets; null when none exhausted. */
  resetsAt: string | null;
}

const QUOTA_NAMES: GitHubQuotaName[] = ['core', 'search', 'graphql'];

/**
 * Which GitHub quotas are exhausted and when they come back (§20 GitHub:
 * rate-limit state honest — name the quota and the reset, not just "limited").
 * A quota with limit 0 is unreported, never exhausted.
 */
export function githubQuotaNotice(
  quotas: Partial<Record<GitHubQuotaName, GitHubQuota | null | undefined>> | null | undefined,
): GitHubQuotaNotice {
  const exhausted = QUOTA_NAMES.filter((name) => {
    const quota = quotas?.[name];
    return quota != null && quota.limit > 0 && quota.remaining <= 0;
  }).sort((a, b) => (quotas?.[a]?.resetAt ?? '').localeCompare(quotas?.[b]?.resetAt ?? ''));
  const last = exhausted[exhausted.length - 1];
  return {
    exhausted,
    resetsAt: last ? (quotas?.[last]?.resetAt ?? null) : null,
  };
}
