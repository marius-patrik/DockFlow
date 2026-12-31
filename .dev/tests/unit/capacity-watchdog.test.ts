import { describe, expect, test } from 'bun:test';
import { parseTodoRows } from '../../scripts/capacity-watchdog-parse-todo-rows';
import { planCapacity } from '../../scripts/plan-capacity';
import { slugify } from '../../scripts/slugify';

const md = [
  '| Item | Priority | Active | Branch | Files | Status/counts |',
  '|---|---|---|---|---|---|',
  '| 1. Client working | P0 | yes | `agent/client` | `packages/client/src/App.tsx` | verifying |',
  '| 2. UX forms | P0 | no | — | `packages/client/src/forms.ts` | next |',
  '| 3. Shell polish | P0 | no | — | `packages/client/src/App.tsx` | next |',
  '| 4. Cordis | P0 | no | — | `docs/x.md` | Needs maintainer approval — do not implement |',
  '| 5. Parity thing | P2 | no | — | `packages/client/src/y.ts` | frozen |',
].join('\n');

describe('capacity watchdog', () => {
  test('parses TODO rows with counts reconciling', () => {
    const rows = parseTodoRows(md);
    expect(rows).toHaveLength(5);
    const plan = planCapacity({ rows, running: 8, cap: 8, loadOk: true });
    expect(plan.counts).toEqual({
      todo: 5,
      active: 1,
      unclaimed: 2,
      integrator: 1,
      coordinator: 1,
    });
    expect(plan.atMax).toBe(true);
  });

  test('below cap produces refill assignments partitioned integrator/coordinator', () => {
    const plan = planCapacity({ rows: parseTodoRows(md), running: 6, cap: 8, loadOk: true });
    expect(plan.shortfall).toBe(2);
    expect(plan.assignments.map((a) => [a.row, a.owner])).toEqual([
      [2, 'coordinator'],
      [3, 'integrator'],
    ]);
    expect(plan.atMax).toBe(false);
  });

  test('dependent row stacks on the active branch sharing its files', () => {
    const plan = planCapacity({ rows: parseTodoRows(md), running: 6, cap: 8, loadOk: true });
    expect(plan.assignments[1]?.stackOn).toBe('agent/client');
    expect(plan.assignments[1]?.command).toContain('--stack-on agent/client');
    expect(plan.assignments[0]?.stackOn).toBeNull();
  });

  test('overload halves new starts, never below running', () => {
    const rows = parseTodoRows(md);
    expect(planCapacity({ rows, running: 0, cap: 8, loadOk: false }).effectiveCap).toBe(4);
    expect(planCapacity({ rows, running: 7, cap: 8, loadOk: false }).effectiveCap).toBe(7);
  });

  test('owner filter only assigns that coordinator rows', () => {
    const plan = planCapacity({
      rows: parseTodoRows(md),
      running: 0,
      cap: 8,
      loadOk: true,
      owner: 'coordinator',
    });
    expect(plan.assignments.map((a) => a.row)).toEqual([2]);
  });

  test('slug is stable and row-prefixed', () => {
    expect(slugify('UX phase 57: forms!', 208)).toBe('todo-208-ux-phase-57-forms');
  });
});
