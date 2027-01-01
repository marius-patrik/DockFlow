import { describe, expect, test } from 'bun:test';

import { isReadyToMerge, prReadyRefusals } from '../../scripts/pr-ready-gate';

const green = {
  isDraft: false,
  mergeable: 'MERGEABLE',
  mergeStateStatus: 'CLEAN',
  statusCheckRollup: [{ status: 'COMPLETED', conclusion: 'SUCCESS', name: 'Verify' }],
  body: '- [x] Code review complete\n- [x] Contract complete (rows named)',
};

describe('prReadyGate', () => {
  test('contract complete and CI green on exact head is ready', () => {
    expect(isReadyToMerge(green)).toBe(true);
    expect(prReadyRefusals(green)).toEqual([]);
  });

  test('red, pending, behind, conflicting, draft, unchecked contract are not ready', () => {
    expect(
      prReadyRefusals({
        ...green,
        statusCheckRollup: [{ status: 'COMPLETED', conclusion: 'FAILURE', name: 'Verify' }],
      }),
    ).toContain('CI FAILURE: Verify');
    expect(
      prReadyRefusals({
        ...green,
        statusCheckRollup: [{ status: 'IN_PROGRESS', conclusion: null, name: 'Verify' }],
      }),
    ).toContain('CI pending: Verify');
    expect(prReadyRefusals({ ...green, mergeStateStatus: 'BEHIND' })).toContain('behind base');
    expect(
      prReadyRefusals({ ...green, mergeable: 'CONFLICTING', mergeStateStatus: 'DIRTY' }),
    ).toContain('conflicting with base');
    expect(prReadyRefusals({ ...green, isDraft: true })).toContain('draft');
    expect(prReadyRefusals({ ...green, body: '- [ ] Contract complete' })).toContain(
      'contract-complete checkbox unchecked',
    );
    expect(prReadyRefusals({ ...green, statusCheckRollup: [] })).toContain('no CI checks reported');
  });
});
