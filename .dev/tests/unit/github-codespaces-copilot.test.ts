import { describe, expect, test } from 'bun:test';
import { codespaceCanStart } from '../../../packages/client/src/lib/codespace-can-start';
import { codespaceCanStop } from '../../../packages/client/src/lib/codespace-can-stop';
import { codespaceStateLabel } from '../../../packages/client/src/lib/codespace-state-label';
import { copilotPlanLabel } from '../../../packages/client/src/lib/copilot-plan-label';
import { copilotPolicyLabel } from '../../../packages/client/src/lib/copilot-policy-label';
import { machineLabel } from '../../../packages/client/src/lib/machine-label';
import { parseOwnerRepo } from '../../../packages/client/src/lib/parse-owner-repo';
import { summarizeCopilotSeats } from '../../../packages/client/src/lib/summarize-copilot-seats';
import { validateCodespaceSecretName } from '../../../packages/client/src/lib/validate-codespace-secret-name';
import { validateCopilotUsernames } from '../../../packages/client/src/lib/validate-copilot-usernames';
import { validateCreateCodespace } from '../../../packages/client/src/lib/validate-create-codespace';

describe('github codespaces + copilot engine', () => {
  test('state labels and eligibility', () => {
    expect(codespaceStateLabel('Available')).toBe('Running');
    expect(codespaceStateLabel('Shutdown')).toBe('Stopped');
    expect(codespaceStateLabel('Whatever')).toBe('Whatever');
    expect(codespaceCanStart('Shutdown')).toBe(true);
    expect(codespaceCanStart('Available')).toBe(false);
    expect(codespaceCanStop('Available')).toBe(true);
    expect(codespaceCanStop('Shutdown')).toBe(false);
  });

  test('machine label', () => {
    expect(
      machineLabel({
        name: 'standardLinux32gb',
        displayName: '4-core',
        cpus: 4,
        memoryGb: 16,
        storageGb: 32,
      }),
    ).toBe('4-core (4 CPU · 16 GB RAM · 32 GB storage)');
    expect(
      machineLabel({ name: 'basic', displayName: '', cpus: 0, memoryGb: 0, storageGb: 0 }),
    ).toBe('basic');
  });

  test('secret name rules', () => {
    expect(validateCodespaceSecretName('MY_TOKEN')).toBeNull();
    expect(validateCodespaceSecretName('1BAD')).toContain('must not start with a digit');
    expect(validateCodespaceSecretName('GITHUB_TOKEN')).toContain('GITHUB_');
    expect(validateCodespaceSecretName('has-dash')).not.toBeNull();
    expect(validateCodespaceSecretName('')).not.toBeNull();
  });

  test('create validation bounds', () => {
    expect(validateCreateCodespace({ owner: 'example-org', repo: 'example-repo' })).toEqual([]);
    expect(
      validateCreateCodespace({ owner: 'bad owner', repo: 'x', idleTimeoutMinutes: 3 }),
    ).toHaveLength(2);
    expect(
      validateCreateCodespace({ owner: 'a', repo: 'b', retentionPeriodMinutes: 99_999 }),
    ).toHaveLength(1);
    expect(
      validateCreateCodespace({ owner: 'a', repo: 'b', devcontainerPath: '.devcontainer/x.json' }),
    ).toHaveLength(1);
    expect(
      validateCreateCodespace({ owner: 'a', repo: 'b', displayName: 'x'.repeat(49) }),
    ).toHaveLength(1);
  });

  test('owner/repo parsing', () => {
    expect(parseOwnerRepo(' example-org/example-repo ')).toEqual({
      owner: 'example-org',
      repo: 'example-repo',
    });
    expect(parseOwnerRepo('just-a-name')).toBeNull();
    expect(parseOwnerRepo('a/b/c')).toBeNull();
  });

  test('copilot labels and seat summary', () => {
    expect(copilotPlanLabel('business')).toBe('Copilot Business');
    expect(copilotPlanLabel(null)).toBe('No Copilot plan');
    expect(copilotPolicyLabel('block')).toBe('Blocked');
    expect(copilotPolicyLabel('assign_selected')).toBe('Assign to selected members');
    expect(
      summarizeCopilotSeats([
        { lastActivityAt: '2026-12-01', pendingCancellationDate: null },
        { lastActivityAt: null, pendingCancellationDate: '2027-01-01' },
        { lastActivityAt: null, pendingCancellationDate: null },
      ]),
    ).toEqual({ total: 3, active: 1, inactive: 2, pendingCancellation: 1 });
  });

  test('username validation', () => {
    expect(validateCopilotUsernames(['username', 'some-one'])).toBeNull();
    expect(validateCopilotUsernames([])).not.toBeNull();
    expect(validateCopilotUsernames(['bad name'])).toContain('not a valid GitHub login');
  });
});
