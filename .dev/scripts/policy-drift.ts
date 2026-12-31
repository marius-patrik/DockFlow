import type { BranchPolicy, Protection } from './branch-protection';
import { missingChecks } from './missing-checks';

export function policyDrift(policy: BranchPolicy, actual: Protection): string[] {
  const drift: string[] = [];
  const checks = actual.required_status_checks;
  const contexts = checks?.contexts ?? [];
  for (const check of missingChecks(contexts, policy.requiredChecks)) {
    drift.push(`missing required check ${check}`);
  }
  for (const check of contexts) {
    if (!policy.requiredChecks.includes(check)) drift.push(`unexpected required check ${check}`);
  }
  if ((checks?.strict ?? false) !== policy.strict) {
    drift.push(`strict=${checks?.strict ?? false}, want ${policy.strict}`);
  }
  const hasPrRequirement = actual.required_pull_request_reviews != null;
  if (hasPrRequirement !== policy.requirePullRequest) {
    drift.push(`pull-request requirement=${hasPrRequirement}, want ${policy.requirePullRequest}`);
  }
  if (actual.allow_force_pushes?.enabled) drift.push('force pushes allowed');
  if (actual.allow_deletions?.enabled) drift.push('deletions allowed');
  if (!actual.enforce_admins?.enabled) drift.push('admins not enforced');
  return drift;
}
