import { describe, expect, test } from 'bun:test';
import { BRANCH_POLICIES, REQUIRED_CHECKS } from '../../scripts/branch-protection';
import { missingChecks } from '../../scripts/missing-checks';
import { policyDrift } from '../../scripts/policy-drift';

const clean = {
  enforce_admins: { enabled: true },
  allow_force_pushes: { enabled: false },
  allow_deletions: { enabled: false },
};

describe('branch protection policy', () => {
  test('dev allows direct integrator push with CI on push', () => {
    const dev = BRANCH_POLICIES.find((p) => p.branch === 'dev');
    expect(dev).toBeDefined();
    expect(
      policyDrift(dev!, {
        ...clean,
        required_status_checks: null,
        required_pull_request_reviews: null,
      }),
    ).toEqual([]);
  });

  test('dev with PR requirement and strict checks drifts', () => {
    const dev = BRANCH_POLICIES.find((p) => p.branch === 'dev')!;
    const drift = policyDrift(dev, {
      ...clean,
      required_status_checks: { strict: true, contexts: [...REQUIRED_CHECKS] },
      required_pull_request_reviews: { required_approving_review_count: 0 },
    });
    expect(drift.length).toBeGreaterThan(0);
  });

  test('main requires the full strict gate set via PR', () => {
    const main = BRANCH_POLICIES.find((p) => p.branch === 'main')!;
    expect(
      policyDrift(main, {
        ...clean,
        required_status_checks: { strict: true, contexts: [...REQUIRED_CHECKS] },
        required_pull_request_reviews: { required_approving_review_count: 0 },
      }),
    ).toEqual([]);
    expect(missingChecks(['Up to date with base'])).toEqual([
      'Verify',
      'Typecheck',
      'Lint',
      'Format',
      'Dead code',
    ]);
  });
});
