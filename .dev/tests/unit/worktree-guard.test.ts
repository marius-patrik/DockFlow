import { describe, expect, test } from 'bun:test';
import { evaluateGuard } from '../../scripts/worktree-guard';

// Row 7 landing gate: work happens in slot worktrees; direct
// commits on dev/main are blocked unless the integrator escape
// is explicit. Positive verdicts, exact ok flag per case.
describe('worktree guard', () => {
  test('slot and slice branches commit freely', () => {
    for (const branch of ['agent/slot-3-task', 'agent/annie-audit-landing-verify', 'feature/x']) {
      const verdict = evaluateGuard({ branch, allowMainCommit: false });
      expect(verdict.ok).toBe(true);
      expect(verdict.reason).toContain(branch);
    }
  });

  test('direct dev/main/master commits are blocked with the fix named', () => {
    for (const branch of ['dev', 'main', 'master']) {
      const verdict = evaluateGuard({ branch, allowMainCommit: false });
      expect(verdict.ok).toBe(false);
      expect(verdict.reason).toContain('worktree-by-default');
      expect(verdict.reason).toContain('DOCKFLOW_ALLOW_MAIN_COMMIT=1');
    }
  });

  test('explicit integrator escape allows dev/main, detached HEAD passes', () => {
    expect(evaluateGuard({ branch: 'dev', allowMainCommit: true }).ok).toBe(true);
    expect(evaluateGuard({ branch: 'main', allowMainCommit: true }).ok).toBe(true);
    // Outside a checkout / detached: docs tooling and tarballs pass.
    expect(evaluateGuard({ branch: null, allowMainCommit: false })).toEqual({
      ok: true,
      reason: 'not a git checkout',
    });
  });
});
