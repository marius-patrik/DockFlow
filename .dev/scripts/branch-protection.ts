/**
 * Branch protection policy (Patrik 2026-12-28: do whatever makes it
 * better — per-slice PRs + strict up-to-date made landing the
 * bottleneck: 201 open PRs, 0 clean roots, 59% CI cancelled).
 *
 *   bun .dev/scripts/branch-protection.ts [--apply]
 *
 * dev is the integration branch: the integrator batch-merges slice
 * branches locally, verifies once per batch, and pushes dev
 * directly. No PR requirement, no strict up-to-date, no required
 * status checks (those only gate PR merges / block direct pushes);
 * CI still runs on every dev push (ci.yml push trigger) and a red
 * dev is fixed forward immediately. Force-push and deletion stay
 * blocked, admins included.
 *
 * main is promotion-only: PR dev -> main, strict, full required
 * check set, admins included.
 *
 * Without --apply this reports drift and exits 1 on any; --apply
 * writes the policy to GitHub and re-reads it.
 */
export const REQUIRED_CHECKS = [
  'Verify',
  'Typecheck',
  'Lint',
  'Format',
  'Dead code',
  'Up to date with base',
] as const;

export interface BranchPolicy {
  branch: 'dev' | 'main';
  requiredChecks: readonly string[];
  strict: boolean;
  requirePullRequest: boolean;
}

export const BRANCH_POLICIES: readonly BranchPolicy[] = [
  { branch: 'dev', requiredChecks: [], strict: false, requirePullRequest: false },
  { branch: 'main', requiredChecks: REQUIRED_CHECKS, strict: true, requirePullRequest: true },
];

export function missingChecks(
  contexts: readonly string[],
  required: readonly string[] = REQUIRED_CHECKS,
): string[] {
  return required.filter((check) => !contexts.includes(check));
}

interface Protection {
  required_status_checks?: { strict: boolean; contexts: string[] } | null;
  required_pull_request_reviews?: unknown;
  enforce_admins?: { enabled: boolean };
  allow_force_pushes?: { enabled: boolean };
  allow_deletions?: { enabled: boolean };
}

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

async function gh(args: string[], input?: string): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(['gh', ...args], {
    stdout: 'pipe',
    stderr: 'pipe',
    stdin: input === undefined ? 'ignore' : 'pipe',
  });
  if (input !== undefined && proc.stdin) {
    proc.stdin.write(input);
    await proc.stdin.end();
  }
  const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
  return { code: await proc.exited, out };
}

async function protectionFor(branch: string): Promise<Protection> {
  const { code, out } = await gh([
    'api',
    `repos/marius-patrik/DockFlow/branches/${branch}/protection`,
  ]);
  if (code !== 0) throw new Error(`gh api failed for ${branch}:\n${out}`);
  return JSON.parse(out) as Protection;
}

async function apply(policy: BranchPolicy): Promise<void> {
  const body = {
    required_status_checks:
      policy.requiredChecks.length === 0
        ? null
        : { strict: policy.strict, contexts: [...policy.requiredChecks] },
    enforce_admins: true,
    required_pull_request_reviews: policy.requirePullRequest
      ? {
          dismiss_stale_reviews: true,
          require_code_owner_reviews: false,
          require_last_push_approval: false,
          required_approving_review_count: 0,
        }
      : null,
    restrictions: null,
    required_linear_history: false,
    allow_force_pushes: false,
    allow_deletions: false,
    block_creations: false,
    required_conversation_resolution: policy.requirePullRequest,
    lock_branch: false,
    allow_fork_syncing: false,
  };
  const { code, out } = await gh(
    [
      'api',
      '-X',
      'PUT',
      `repos/marius-patrik/DockFlow/branches/${policy.branch}/protection`,
      '--input',
      '-',
    ],
    JSON.stringify(body),
  );
  if (code !== 0) throw new Error(`apply failed for ${policy.branch}:\n${out}`);
}

if (import.meta.main) {
  const doApply = process.argv.includes('--apply');
  let drift = false;
  for (const policy of BRANCH_POLICIES) {
    let problems = policyDrift(policy, await protectionFor(policy.branch));
    if (problems.length > 0 && doApply) {
      await apply(policy);
      problems = policyDrift(policy, await protectionFor(policy.branch));
    }
    if (problems.length > 0) {
      drift = true;
      console.log(`${policy.branch}: drift: ${problems.join('; ')}`);
    } else {
      console.log(
        policy.requirePullRequest
          ? `${policy.branch}: PR-only, strict, ${policy.requiredChecks.length} required checks`
          : `${policy.branch}: direct integrator push, CI on push, no force-push/deletion`,
      );
    }
  }
  if (drift) process.exit(1);
}
