import { describe, expect, test } from 'bun:test';
import { claimConflict } from '../../scripts/claim-conflict';
import { wipDecision } from '../../scripts/efficiency-wip-decision';
import { firstError } from '../../scripts/first-error';
import { median } from '../../scripts/median';
import { parseTodo } from '../../scripts/parse-todo';
import { selectBatch } from '../../scripts/select-batch';

const plan = `# PLAN
## TODO
| Item | Priority | Active | Branch | Files | Status |
|---|---|---|---|---|---|
| 1. Human run | P0 | no | — | ux.md | maintainer guided run |
| 2. Plugin loader | P0 | yes | agent/a | packages/lib/plugin | 2 open boxes |
| 3. DB indexing | P1 | no | — | database.md | 7 open boxes |
| 4. DB constraints | P1 | yes | agent/b | database.md | 2 open boxes |
| 5. Highlight token | P1 | no | — | packages/client | 1 open box |
## BACKLOG
| 6. Later | P1 | no | — | x | later |
`;

describe('efficiency batch', () => {
  test('parses TODO only and freezes closable collision-partitioned work', () => {
    const rows = parseTodo(plan);
    expect(rows.map((r) => r.name)).toEqual([
      'Human run',
      'Plugin loader',
      'DB indexing',
      'DB constraints',
      'Highlight token',
    ]);
    const batch = selectBatch(rows, 4);
    expect(batch.map((r) => r.name)).toEqual([
      'Plugin loader',
      'Highlight token',
      'DB constraints',
      'DB indexing',
    ]);
    expect(new Set(batch.map((r) => r.owner)).size).toBe(2);
    expect(
      batch
        .filter((r) => r.domain === 'database')
        .every((r) => r.owner === batch.find((x) => x.domain === 'database')?.owner),
    ).toBe(true);
  });

  test('claims refuse domain and file collisions', () => {
    const claims = [
      {
        owner: 'annie',
        row: 'DB constraints',
        branch: 'agent/b',
        domain: 'database',
        files: ['database.md'],
        claimedAt: '2026-12-29T23:00:00Z',
        checkpointAt: '2026-12-29T23:00:00Z',
      },
    ];
    expect(
      claimConflict(claims, { branch: 'agent/c', domain: 'database', files: [] })?.branch,
    ).toBe('agent/b');
    expect(
      claimConflict(claims, { branch: 'agent/c', domain: 'shell', files: ['database.md'] })?.branch,
    ).toBe('agent/b');
    expect(
      claimConflict(claims, { branch: 'agent/c', domain: 'shell', files: ['x.ts'] }),
    ).toBeUndefined();
  });

  test('WIP follows landing quality and metrics helpers are exact', () => {
    expect(wipDecision({ firstPassRate: 0.95, held: 1 }).limit).toBe(16);
    expect(wipDecision({ firstPassRate: 0.5, held: 8 }).limit).toBe(6);
    expect(median([1, 3, 2])).toBe(2);
    expect(firstError('warning: noise\ninfo: x\nerror: biome format failed')).toBe(
      'error: biome format failed',
    );
  });
});
