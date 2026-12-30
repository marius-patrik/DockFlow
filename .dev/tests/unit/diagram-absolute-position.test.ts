import { describe, expect, test } from 'bun:test';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { absolutePosition } from '@dockflow/plugin-diagram/components/diagram/absolute-position';
import type { DNode } from '@dockflow/plugin-diagram/components/diagram/diagram-types';

function node(id: string, x: number, y: number, parentId?: string): DNode {
  return omitUndefined({
    id,
    type: 'diagram' as const,
    position: { x, y },
    parentId,
    data: { label: id, shape: parentId ? ('rect' as const) : ('group' as const) },
  });
}

describe('absolutePosition', () => {
  test('top-level node keeps its own position', () => {
    const a = node('a', 10, 20);
    expect(absolutePosition(a, [a])).toEqual({ x: 10, y: 20 });
  });

  test('nested node sums every ancestor offset', () => {
    const group = node('g', 100, 50);
    const inner = node('i', 5, 5, 'g');
    const leaf = node('l', 1, 2, 'i');
    expect(absolutePosition(leaf, [group, inner, leaf])).toEqual({ x: 106, y: 57 });
  });

  test('missing parent stops the walk instead of throwing', () => {
    const orphan = node('o', 3, 4, 'gone');
    expect(absolutePosition(orphan, [orphan])).toEqual({ x: 3, y: 4 });
  });
});
