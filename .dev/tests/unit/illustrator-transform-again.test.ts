import { describe, expect, test } from 'bun:test';
import { describeTransform } from '@dockflow/plugin-vector/functions/illustrator/describe-transform';
import {
  createDocument,
  nodeBounds,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { recordTransform } from '@dockflow/plugin-vector/functions/illustrator/record-transform';
import { transformAgain } from '@dockflow/plugin-vector/functions/illustrator/transform-again';

const rect = (id: string, x: number, y: number): VectorNode =>
  ({
    kind: 'shape',
    id,
    name: id,
    shape: 'rect',
    x,
    y,
    width: 100,
    height: 50,
    appearance: { opacity: 1, items: [] },
    visible: true,
    locked: false,
  }) as VectorNode;

const docWith = (...nodes: VectorNode[]) => ({ ...createDocument('t'), nodes });

describe('transform again (PLAN 72)', () => {
  test('move+copy repeats chain from the newest copy', () => {
    const doc = docWith(rect('a', 0, 0));
    const last = recordTransform({ kind: 'move', dx: 120, dy: 0 }, { copy: true });
    const result = transformAgain(doc, ['a'], last, 3);
    expect(result.refusal).toBeNull();
    expect(result.applied).toBe(3);
    expect(result.document.nodes).toHaveLength(4);
    const xs = result.document.nodes.map((n) => nodeBounds(n).x).sort((p, q) => p - q);
    expect(xs).toHaveLength(4);
    [0, 120, 240, 360].forEach((x, i) => {
      expect(xs[i]).toBeCloseTo(x);
    });
    expect(result.label).toBe('Transform Again: Move 120, 0');
  });

  test('rotate+copy around an absolute pivot fans copies', () => {
    const doc = docWith(rect('a', 100, 0));
    const last = recordTransform(
      { kind: 'rotate', angle: 90 },
      { copy: true, pivot: { x: 0, y: 0 } },
    );
    expect(last?.pivotMode).toBe('absolute');
    const result = transformAgain(doc, ['a'], last, 2);
    expect(result.document.nodes).toHaveLength(3);
    const newest = result.document.nodes.find((n) => n.id === result.nodeIds[0]);
    const b = nodeBounds(newest as VectorNode);
    // Two quarter-turns about origin: rect lands at x in [-200,-100].
    expect(b.x).toBeCloseTo(-200);
    expect(b.y).toBeCloseTo(-50);
  });

  test('non-copy repeat re-transforms the same selection', () => {
    const doc = docWith(rect('a', 0, 0));
    const last = recordTransform({ kind: 'scale', scaleX: 200, scaleY: 100 });
    const result = transformAgain(doc, ['a'], last, 2);
    expect(result.document.nodes).toHaveLength(1);
    expect(nodeBounds(result.document.nodes[0] as VectorNode).width).toBeCloseTo(400);
  });

  test('no-op transforms are not recorded', () => {
    expect(recordTransform({ kind: 'move', dx: 0, dy: 0 })).toBeNull();
    expect(recordTransform({ kind: 'rotate', angle: 360 })).toBeNull();
    expect(recordTransform({ kind: 'scale', scaleX: 100, scaleY: 100 })).toBeNull();
    expect(recordTransform({ kind: 'scale', scaleX: 0, scaleY: 50 })).toBeNull();
    expect(recordTransform({ kind: 'move', dx: Number.NaN, dy: 1 })).toBeNull();
  });

  test('fail-closed named refusals, document untouched', () => {
    const doc = docWith(rect('a', 0, 0));
    const last = recordTransform({ kind: 'move', dx: 10, dy: 0 });
    expect(transformAgain(doc, ['a'], null).refusal).toBe('no-transform-recorded');
    expect(transformAgain(doc, [], last).refusal).toBe('no-selection');
    expect(transformAgain(doc, ['missing'], last).refusal).toBe('selection-not-found');
    expect(transformAgain(doc, ['a'], last, 0).refusal).toBe('invalid-repeat-count');
    expect(transformAgain(doc, ['a'], last, 101).refusal).toBe('invalid-repeat-count');
    expect(transformAgain(doc, ['a'], last, 1.5).refusal).toBe('invalid-repeat-count');
    expect(transformAgain(doc, ['a'], null).document).toBe(doc);
  });

  test('describe covers every kind', () => {
    expect(describeTransform({ kind: 'rotate', angle: 90 })).toBe('Rotate 90°');
    expect(describeTransform({ kind: 'reflect', axis: 'vertical' })).toBe('Reflect vertical');
    expect(describeTransform({ kind: 'reflect', axis: 'angle', angle: 45 })).toBe(
      'Reflect 45° axis',
    );
    expect(describeTransform({ kind: 'scale', scaleX: 50, scaleY: 200 })).toBe('Scale 50% × 200%');
    expect(describeTransform({ kind: 'shear', angle: 10, axis: 'horizontal' })).toBe(
      'Shear 10° horizontal',
    );
  });
});
