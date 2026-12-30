import { describe, expect, test } from 'bun:test';
import {
  applyBreakpointReconciliation,
  planBreakpointSync,
  reconcileBreakpointSync,
  summarizeBreakpointSync,
} from '../../../packages/client/src/lib/debug-breakpoint-sync';
import type { Breakpoint } from '../../../packages/client/src/lib/debug-breakpoints';

const bp = (overrides: Partial<Breakpoint> & { id: string }): Breakpoint => ({
  kind: 'line',
  enabled: true,
  source: 'src/main.ts',
  line: 10,
  ...overrides,
});

describe('debug breakpoint sync (PLAN 45)', () => {
  test('plans one sorted request per source with condition fields carried', () => {
    const plan = planBreakpointSync(
      [
        bp({ id: 'b', line: 30 }),
        bp({ id: 'a', line: 10, condition: 'x > 1', hitCondition: '>= 3' }),
        bp({ id: 'c', source: 'src/util.ts', line: 5, logMessage: 'hi {x}' }),
        bp({ id: 'd', line: 10, column: 4 }),
      ],
      7,
    );
    expect(plan.generation).toBe(7);
    expect(plan.issues).toEqual([]);
    expect(plan.requests.map((request) => request.source)).toEqual(['src/main.ts', 'src/util.ts']);
    expect(plan.requests[0]?.breakpointIds).toEqual(['a', 'd', 'b']);
    expect(plan.requests[0]?.breakpoints[0]).toEqual({
      line: 10,
      condition: 'x > 1',
      hitCondition: '>= 3',
    });
    expect(plan.requests[1]?.breakpoints[0]).toEqual({ line: 5, logMessage: 'hi {x}' });
  });

  test('disabled, non-line and invalid breakpoints are skipped by name, never sent', () => {
    const plan = planBreakpointSync(
      [
        bp({ id: 'off', enabled: false }),
        bp({ id: 'fn', kind: 'function', functionName: 'main' }),
        bp({ id: 'bad', line: 0 }),
        bp({ id: 'ok', line: 12 }),
      ],
      1,
    );
    expect(plan.skipped).toEqual([
      { id: 'off', reason: 'disabled' },
      { id: 'fn', reason: 'not-line' },
      { id: 'bad', reason: 'invalid' },
    ]);
    expect(plan.issues.map((issue) => issue.code)).toEqual(['invalid-breakpoint']);
    expect(plan.requests).toHaveLength(1);
    expect(plan.requests[0]?.breakpointIds).toEqual(['ok']);
  });

  test('previously synced source with nothing left gets an empty clearing request', () => {
    const plan = planBreakpointSync([bp({ id: 'off', enabled: false })], 2, [
      'src/main.ts',
      'src/gone.ts',
    ]);
    expect(plan.requests).toEqual([
      { source: 'src/gone.ts', breakpointIds: [], breakpoints: [] },
      { source: 'src/main.ts', breakpointIds: [], breakpoints: [] },
    ]);
    const cleared = reconcileBreakpointSync(plan, 'src/gone.ts', [], 2);
    expect(cleared.status).toBe('applied');
    expect(cleared.entries).toEqual([]);
  });

  test('reconciles verified, moved, unverified and pending positionally', () => {
    const plan = planBreakpointSync(
      [
        bp({ id: 'a', line: 10 }),
        bp({ id: 'b', line: 20 }),
        bp({ id: 'c', line: 30 }),
        bp({ id: 'd', line: 40 }),
      ],
      3,
    );
    const result = reconcileBreakpointSync(
      plan,
      'src/main.ts',
      [
        { verified: true, id: 101, line: 10 },
        { verified: true, id: 102, line: 23, column: 2 },
        { verified: false, message: 'No executable code at this line', reason: 'failed' },
        { verified: false, reason: 'pending' },
      ],
      3,
    );
    expect(result.status).toBe('applied');
    expect(result.entries.map((entry) => [entry.breakpointId, entry.state, entry.movedBy])).toEqual(
      [
        ['a', 'verified', 0],
        ['b', 'moved', 3],
        ['c', 'unverified', 0],
        ['d', 'pending', 0],
      ],
    );
    expect(result.entries[1]?.actualLine).toBe(23);
    expect(result.entries[1]?.adapterId).toBe(102);
    expect(result.entries[2]?.message).toBe('No executable code at this line');
    expect(result.summary).toEqual({ verified: 1, moved: 1, unverified: 1, pending: 1 });
  });

  test('verified without a reported line binds at the requested line', () => {
    const plan = planBreakpointSync([bp({ id: 'a', line: 10 })], 1);
    const result = reconcileBreakpointSync(plan, 'src/main.ts', [{ verified: true }], 1);
    expect(result.entries[0]?.state).toBe('verified');
    expect(result.entries[0]?.actualLine).toBe(10);
  });

  test('stale generation, unknown source and count mismatch refuse and apply nothing', () => {
    const plan = planBreakpointSync([bp({ id: 'a' })], 5);
    const stale = reconcileBreakpointSync(plan, 'src/main.ts', [{ verified: true }], 4);
    expect(stale.status).toBe('stale-generation');
    expect(stale.entries).toEqual([]);
    expect(stale.issues[0]?.code).toBe('stale-generation');

    const unknown = reconcileBreakpointSync(plan, 'src/other.ts', [], 5);
    expect(unknown.status).toBe('unknown-source');
    expect(unknown.issues[0]?.code).toBe('unknown-source');

    const mismatch = reconcileBreakpointSync(plan, 'src/main.ts', [], 5);
    expect(mismatch.status).toBe('result-count-mismatch');
    expect(mismatch.entries).toEqual([]);
    expect(mismatch.issues[0]?.code).toBe('result-count-mismatch');
  });

  test('invalid verified line and duplicate adapter ids are named issues', () => {
    const plan = planBreakpointSync([bp({ id: 'a', line: 10 }), bp({ id: 'b', line: 20 })], 1);
    const result = reconcileBreakpointSync(
      plan,
      'src/main.ts',
      [
        { verified: true, id: 9, line: 0 },
        { verified: true, id: 9, line: 20 },
      ],
      1,
    );
    expect(result.entries[0]?.state).toBe('unverified');
    expect(result.entries[0]?.actualLine).toBeUndefined();
    expect(result.entries[1]?.state).toBe('verified');
    expect(result.issues.map((issue) => issue.code)).toEqual([
      'invalid-result-line',
      'duplicate-adapter-id',
    ]);
  });

  test('applying a reconciliation moves only adapter-moved breakpoints, input untouched', () => {
    const breakpoints = [
      bp({ id: 'a', line: 10 }),
      bp({ id: 'b', line: 20 }),
      bp({ id: 'c', line: 30 }),
    ];
    const plan = planBreakpointSync(breakpoints, 1);
    const reconciliation = reconcileBreakpointSync(
      plan,
      'src/main.ts',
      [{ verified: true, line: 10 }, { verified: true, line: 18, column: 6 }, { verified: false }],
      1,
    );
    const applied = applyBreakpointReconciliation(breakpoints, reconciliation);
    expect(applied.movedIds).toEqual(['b']);
    expect(applied.breakpoints.map((entry) => entry.line)).toEqual([10, 18, 30]);
    expect(applied.breakpoints[1]?.column).toBe(6);
    expect(breakpoints.map((entry) => entry.line)).toEqual([10, 20, 30]);
  });

  test('summary aggregates applied sources and counts refusals separately', () => {
    const plan = planBreakpointSync(
      [bp({ id: 'a', line: 10 }), bp({ id: 'b', source: 'src/util.ts', line: 5 })],
      2,
    );
    const main = reconcileBreakpointSync(plan, 'src/main.ts', [{ verified: true, line: 11 }], 2);
    const util = reconcileBreakpointSync(plan, 'src/util.ts', [{ verified: false }], 2);
    const stale = reconcileBreakpointSync(plan, 'src/util.ts', [{ verified: true }], 1);
    expect(summarizeBreakpointSync([main, util, stale])).toEqual({
      verified: 0,
      moved: 1,
      unverified: 1,
      pending: 0,
      refused: 1,
    });
  });
});
