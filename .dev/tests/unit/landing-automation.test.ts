import { describe, expect, test } from 'bun:test';
import {
  batchBranchName,
  batchCountDecision,
  batchOverlaps,
  classifyRateLimit,
  colourBatches,
  planConstituentActions,
  reconcileTodoFiles,
  restPrToPr,
  withRateLimitBackoff,
} from '../../scripts/landing-automation';
import { BACKLOG_LATER_MARKER, NEEDS_MAINTAINER_APPROVAL_MARKER } from '../../scripts/todo-table';

const tip = (branch: string, size: number, files: string[]) => ({ branch, size, files });

describe('graph-colour batching by file overlap', () => {
  test('shared-file tips land in different batches', () => {
    const tips = [
      tip('a', 5, ['packages/client/src/x.ts']),
      tip('b', 5, ['packages/client/src/x.ts']),
      tip('c', 5, ['packages/client/src/y.ts']),
      tip('d', 5, ['packages/client/src/y.ts']),
    ];
    const groups = colourBatches(tips, 2);
    expect(groups).toHaveLength(2);
    expect(batchOverlaps(groups)).toBe(0);
    expect(groups.flat()).toHaveLength(4);
  });

  test('bookkeeping files do not make the graph a clique', () => {
    const tips = [
      tip('a', 1, ['.agents/TODO.md', 'packages/client/src/a.ts']),
      tip('b', 1, ['.agents/TODO.md', 'packages/client/src/b.ts']),
    ];
    expect(batchOverlaps(colourBatches(tips, 1))).toBe(0);
  });

  test('unavoidable overlap minimised, sizes balanced', () => {
    const tips = Array.from({ length: 6 }, (_, i) =>
      tip(`t${i}`, 10, ['packages/client/src/hot.ts']),
    );
    const groups = colourBatches(tips, 3);
    expect(groups.map((g) => g.length).sort()).toEqual([2, 2, 2]);
  });
});

describe('mega-batch + deterministic branch names', () => {
  test('pile over threshold is one mega-batch; explicit/serial win', () => {
    expect(batchCountDecision({ tipCount: 25, requested: null, serial: false })).toEqual({
      batches: 1,
      mega: true,
      reason: expect.stringContaining('mega-batch'),
    });
    expect(batchCountDecision({ tipCount: 24, requested: null, serial: false }).mega).toBe(false);
    expect(batchCountDecision({ tipCount: 90, requested: 4, serial: false }).batches).toBe(4);
    expect(batchCountDecision({ tipCount: 90, requested: null, serial: true }).batches).toBe(0);
  });

  test('same constituent set retries on the same branch name', () => {
    expect(batchBranchName(['b', 'a'], 0)).toBe(batchBranchName(['a', 'b'], 0));
    expect(batchBranchName(['a'], 0)).not.toBe(batchBranchName(['a', 'b'], 0));
    expect(batchBranchName(['a'], 0)).toMatch(/^agent\/land-batch-[0-9a-f]{10}-1$/);
  });
});

describe('github rate-limit backoff', () => {
  test('classifies primary/secondary/429 and honours headers', () => {
    expect(classifyRateLimit('API rate limit exceeded').limited).toBe(true);
    expect(classifyRateLimit('Retry-After: 120').waitMs).toBe(0); // not limited alone
    expect(classifyRateLimit('429 too many requests retry-after: 30').waitMs).toBe(30_000);
    expect(classifyRateLimit('secondary rate limit').waitMs).toBe(60_000);
    expect(classifyRateLimit('secondary rate limit', 2).waitMs).toBe(240_000);
    expect(classifyRateLimit('merge conflict').limited).toBe(false);
    const reset = Math.floor(Date.now() / 1000) + 90;
    const v = classifyRateLimit(`403 rate limit x-ratelimit-reset: ${reset}`);
    expect(v.waitMs).toBeGreaterThan(80_000);
  });

  test('retries the same request after backoff, then succeeds', async () => {
    let calls = 0;
    const sleeps: number[] = [];
    const result = await withRateLimitBackoff(
      async () =>
        ++calls < 3 ? { code: 1, out: 'API rate limit exceeded' } : { code: 0, out: 'ok' },
      { sleep: async (ms) => void sleeps.push(ms) },
    );
    expect(result).toEqual({ code: 0, out: 'ok' });
    expect(calls).toBe(3);
    expect(sleeps).toEqual([5_000, 10_000]);
  });

  test('non-rate-limit failure is not retried', async () => {
    let calls = 0;
    const result = await withRateLimitBackoff(async () => {
      calls++;
      return { code: 1, out: 'not found' };
    });
    expect(result.code).toBe(1);
    expect(calls).toBe(1);
  });
});

describe('constituent disarm + duplicate CI cancel plan', () => {
  test('armed ready constituents disarm and cancel; drafts/hold untouched', () => {
    const plan = planConstituentActions(
      [
        { number: 1, headRefName: 'a', isDraft: false, autoMergeRequest: {} },
        { number: 2, headRefName: 'b', isDraft: false, autoMergeRequest: null },
        { number: 3, headRefName: 'c', isDraft: true, autoMergeRequest: {} },
        {
          number: 4,
          headRefName: 'd',
          isDraft: false,
          autoMergeRequest: {},
          labels: [{ name: 'hold' }],
        },
        { number: 5, headRefName: 'other', isDraft: false, autoMergeRequest: {} },
      ],
      ['a', 'b', 'c', 'd'],
    );
    expect(plan.disarm).toEqual([1]);
    expect(plan.cancelCiBranches).toEqual(['a', 'b']);
  });

  test('REST pulls payload maps to hygiene PR shape', () => {
    expect(
      restPrToPr({
        number: 7,
        draft: false,
        head: { ref: 'agent/x', sha: 'abc123' },
        base: { ref: 'dev' },
        labels: [{ name: 'hold' }],
        auto_merge: { enabled_by: {} },
        mergeable_state: 'behind',
      }),
    ).toEqual({
      number: 7,
      headRefName: 'agent/x',
      headRefOid: 'abc123',
      baseRefName: 'dev',
      isDraft: false,
      labels: [{ name: 'hold' }],
      autoMergeRequest: { enabled_by: {} },
      mergeStateStatus: 'BEHIND',
      isExternal: false,
    });
  });
});

describe('PLAN/TODO reconcile across tables', () => {
  const table = (rows: string[]) =>
    [
      '# H',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      ...rows,
      '',
    ].join('\n');
  test('duplicates merge, marker rows re-home, numbers unique', () => {
    // Section placement is marker-driven, not priority-driven
    // (2026-12-29): Beta's later marker homes it in BACKLOG and
    // Gamma's approval marker homes it in DECISIONS; a plain P2
    // row (Delta) stays in TODO.
    const out = reconcileTodoFiles({
      '.agents/TODO.md': table([
        '| 1. Alpha | P0 | yes | — | a.ts | doing · Issue #10 |',
        `| 2. Beta | P2 | no | — | b.ts | ${BACKLOG_LATER_MARKER} |`,
        '| 4. Delta | P2 | no | — | d.ts | open |',
      ]),
      '.agents/BACKLOG.md': table(['| 1. Alpha | P0 | yes | — | a.ts | doing |']),
      '.agents/DECISIONS.md': table([
        `| 3. Gamma | P0 | no | — | c.ts | ${NEEDS_MAINTAINER_APPROVAL_MARKER} |`,
      ]),
    });
    expect(out['.agents/TODO.md']).toContain(
      '| 1. Alpha | P0 | yes | — | a.ts | doing · Issue #10 |',
    );
    expect(out['.agents/TODO.md']).toContain('| 4. Delta | P2 | no | — | d.ts | open |');
    expect(out['.agents/BACKLOG.md']).toContain(
      `| 2. Beta | P2 | no | — | b.ts | ${BACKLOG_LATER_MARKER} |`,
    );
    expect(out['.agents/DECISIONS.md']).toContain(
      `| 3. Gamma | P0 | no | — | c.ts | ${NEEDS_MAINTAINER_APPROVAL_MARKER} |`,
    );
    const all = Object.values(out).join('\n');
    expect(all.match(/Alpha/g)).toHaveLength(1);
    expect(all.match(/Beta/g)).toHaveLength(1);
    expect(all.match(/Gamma/g)).toHaveLength(1);
    expect(all.match(/Delta/g)).toHaveLength(1);
  });
});
