import { describe, expect, test } from 'bun:test';
import { planAutoMerge } from '../../scripts/branch-hygiene-classify';
import { freezeAllowsBranch, freezeAllowsPr, parseClientFreeze } from '../../scripts/client-freeze';

const freeze = parseClientFreeze(
  JSON.stringify({ active: true, allowedPrNumbers: [576, 587], heldPrNumbers: [596] }),
);
const pr = (partial: object) => ({
  number: 1,
  headRefName: 'agent/slice',
  baseRefName: 'dev',
  isDraft: false,
  labels: [],
  autoMergeRequest: null,
  mergeStateStatus: 'CLEAN',
  ...partial,
});

describe('client-working freeze', () => {
  test('config parses, malformed is no freeze', () => {
    expect(freeze.active).toBe(true);
    expect(parseClientFreeze('nope').active).toBe(false);
    expect(parseClientFreeze(null).active).toBe(false);
  });

  test('batches and fix/process/client allowed, features held', () => {
    expect(freezeAllowsPr(pr({ number: 576, headRefName: 'agent/p0-ux-wave-land' }), freeze)).toBe(
      true,
    );
    expect(
      freezeAllowsPr(
        pr({ number: 587, headRefName: 'agent/coordinator-land-trackb-1612' }),
        freeze,
      ),
    ).toBe(true);
    expect(freezeAllowsPr(pr({ headRefName: 'agent/land-batch-202612281700-1' }), freeze)).toBe(
      true,
    );
    expect(freezeAllowsPr(pr({ headRefName: 'agent/mega-batch-1657' }), freeze)).toBe(true);
    expect(freezeAllowsPr(pr({ title: 'fix(client): console errors' }), freeze)).toBe(true);
    expect(freezeAllowsPr(pr({ title: 'ci: desktop trial' }), freeze)).toBe(true);
    expect(freezeAllowsPr(pr({ labels: [{ name: 'freeze-allowed' }] }), freeze)).toBe(true);
    expect(freezeAllowsPr(pr({ headRefName: 'agent/freeze-encoding-1709' }), freeze)).toBe(true);
    // Feature constituents / new implementation: never.
    expect(
      freezeAllowsPr(pr({ number: 596, headRefName: 'agent/p0-anyone-invite-102' }), freeze),
    ).toBe(false);
    expect(freezeAllowsPr(pr({ title: 'feat(anyone): workspace invites' }), freeze)).toBe(false);
    expect(freezeAllowsPr(pr({ headRefName: 'agent/p0-ux56-forms' }), freeze)).toBe(false);
    // Held wins even over a fix-looking title.
    expect(freezeAllowsPr(pr({ number: 596, title: 'fix: x' }), freeze)).toBe(false);
    // Inactive freeze allows everything.
    expect(freezeAllowsPr(pr({ number: 596 }), { ...freeze, active: false })).toBe(true);
  });

  test('branch gate for land-all tips', () => {
    expect(freezeAllowsBranch('agent/p0-ux-wave-land', freeze)).toBe(true);
    expect(freezeAllowsBranch('agent/console-errors-desktop', freeze)).toBe(true);
    expect(freezeAllowsBranch('agent/p0-anyone-invite-102', freeze)).toBe(false);
  });

  test('hygiene plan: batches stay armed, re-armed feature/held disarmed', () => {
    const armed = { autoMergeRequest: { enabledAt: 'x' } };
    expect(
      planAutoMerge({
        freeze,
        prs: [
          pr({ number: 576, headRefName: 'agent/p0-ux-wave-land', ...armed }),
          pr({ number: 587, headRefName: 'agent/coordinator-land-trackb-1612', ...armed }),
          pr({ number: 596, headRefName: 'agent/p0-anyone-invite-102', ...armed }),
          pr({ number: 600, headRefName: 'agent/p0-ux56-forms', ...armed }),
          pr({ number: 601, headRefName: 'agent/p0-new-feature' }),
          pr({ number: 602, title: 'fix(client): blank panel' }),
        ],
      }),
    ).toEqual({ arm: [602], disarm: [596, 600] });
  });
});
