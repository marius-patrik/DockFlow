import { describe, expect, test } from 'bun:test';
import { blockedBy } from '../../scripts/blocked-by';
import { buildStackGraph } from '../../scripts/build-stack-graph';
import type { StackPr } from '../../scripts/pr-stack';
import { renderStackGraph } from '../../scripts/render-stack-graph';
import { retargetPlan } from '../../scripts/retarget-plan';
import { stackRootsToArm } from '../../scripts/stack-roots-to-arm';

const pr = (number: number, headRefName: string, baseRefName: string): StackPr => ({
  number,
  headRefName,
  baseRefName,
});

// Two independent streams: a 3-deep chain with a branch off the middle,
// plus a plain PR straight into dev.
const pile: StackPr[] = [
  pr(1, 'agent/base', 'dev'),
  pr(2, 'agent/mid', 'agent/base'),
  pr(3, 'agent/tip', 'agent/mid'),
  pr(4, 'agent/fork', 'agent/mid'),
  pr(5, 'agent/plain', 'dev'),
  pr(6, 'agent/other-root', 'dev'),
  pr(7, 'agent/other-child', 'agent/other-root'),
];

describe('pr-stack graph', () => {
  test('roots are the landable bottom of each stream', () => {
    const graph = buildStackGraph(pile);
    expect(graph.roots.map((p) => p.number)).toEqual([1, 5, 6]);
    expect(graph.depth.get('agent/tip')).toBe(2);
    expect(graph.depth.get('agent/fork')).toBe(2);
    expect(graph.children.get('agent/mid')?.map((p) => p.number)).toEqual([3, 4]);
  });

  test('order is bottom-up: every parent lands before its children', () => {
    const graph = buildStackGraph(pile);
    const position = new Map(graph.order.map((p, i) => [p.headRefName, i]));
    for (const p of pile) {
      if (p.baseRefName === 'dev') continue;
      expect(position.get(p.baseRefName)).toBeLessThan(position.get(p.headRefName) as number);
    }
    expect(graph.order).toHaveLength(pile.length);
  });

  test('blockedBy names the open parent a child waits on', () => {
    const graph = buildStackGraph(pile);
    expect(blockedBy(graph, 'agent/tip')?.number).toBe(2);
    expect(blockedBy(graph, 'agent/base')).toBeNull();
    expect(blockedBy(graph, 'agent/plain')).toBeNull();
  });

  test('retarget moves children to the merged branch base, layer by layer', () => {
    // agent/base merged: agent/mid becomes a dev root.
    expect(retargetPlan(pile, new Set(['agent/base']))).toEqual([
      { number: 2, headRefName: 'agent/mid', from: 'agent/base', to: 'dev' },
    ]);
    // agent/mid merged while still in the list: its children move to
    // agent/mid's base, keeping the rest of the stack intact.
    expect(retargetPlan(pile, new Set(['agent/mid']))).toEqual([
      { number: 3, headRefName: 'agent/tip', from: 'agent/mid', to: 'agent/base' },
      { number: 4, headRefName: 'agent/fork', from: 'agent/mid', to: 'agent/base' },
    ]);
    // Merged branch already closed/absent: children retarget to dev.
    expect(retargetPlan([pr(9, 'agent/kid', 'agent/gone')], new Set(['agent/gone']))).toEqual([
      { number: 9, headRefName: 'agent/kid', from: 'agent/gone', to: 'dev' },
    ]);
  });

  test('orphans and cycles are surfaced, healthy stacks still order', () => {
    const graph = buildStackGraph([
      ...pile,
      pr(8, 'agent/orphan', 'agent/merged-away'),
      pr(9, 'agent/orphan-kid', 'agent/orphan'),
      pr(10, 'agent/loop-a', 'agent/loop-b'),
      pr(11, 'agent/loop-b', 'agent/loop-a'),
    ]);
    expect(graph.orphans.map((p) => p.number)).toEqual([8]);
    expect(graph.cycles).toHaveLength(1);
    expect([...(graph.cycles[0] ?? [])].sort()).toEqual(['agent/loop-a', 'agent/loop-b']);
    expect(graph.order.map((p) => p.number)).toContain(9);
  });

  test('admission arms stack roots only, never children', () => {
    expect(stackRootsToArm(pile).map((p) => p.number)).toEqual([1, 6]);
  });

  test('render shows each stream as a tree with counts', () => {
    const text = renderStackGraph(buildStackGraph(pile));
    expect(text).toContain('#1 agent/base -> dev');
    expect(text).toContain('  #2 agent/mid -> agent/base');
    expect(text).toContain('    #3 agent/tip -> agent/mid');
    expect(text).toContain('stacks: 3 root(s), 4 stacked PR(s), 0 orphan(s), 0 cycle(s)');
  });
});
