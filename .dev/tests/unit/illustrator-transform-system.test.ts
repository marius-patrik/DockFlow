import { describe, expect, test } from 'bun:test';
import { applyDialogTransform } from '@dockflow/plugin-vector/functions/illustrator/apply-dialog-transform';
import { applyTransformEach } from '@dockflow/plugin-vector/functions/illustrator/apply-transform-each';
import { editBlendSpine } from '@dockflow/plugin-vector/functions/illustrator/edit-blend-spine';
import { freeDistort } from '@dockflow/plugin-vector/functions/illustrator/free-distort';
import {
  createDocument,
  nodeBounds,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { parseUnitExpression } from '@dockflow/plugin-vector/functions/illustrator/parse-unit-expression';
import { puppetPinOrder } from '@dockflow/plugin-vector/functions/illustrator/puppet-pin-order';
import { quadHomography } from '@dockflow/plugin-vector/functions/illustrator/quad-homography';
import { referencePointCoords } from '@dockflow/plugin-vector/functions/illustrator/reference-point-coords';
import { repeatHandleDrag } from '@dockflow/plugin-vector/functions/illustrator/repeat-handle-drag';
import { repeatHandles } from '@dockflow/plugin-vector/functions/illustrator/repeat-handles';
import { transformEachPreview } from '@dockflow/plugin-vector/functions/illustrator/transform-each-preview';
import { transformFillsOnly } from '@dockflow/plugin-vector/functions/illustrator/transform-fills-only';
import { transformPaintOnly } from '@dockflow/plugin-vector/functions/illustrator/transform-paint-only';
import { transformSnapHints } from '@dockflow/plugin-vector/functions/illustrator/transform-snap-hints';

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
    appearance: {
      opacity: 1,
      items: [
        {
          id: `${id}-fill`,
          kind: 'fill',
          visible: true,
          paint: {
            type: 'pattern',
            motif: 'dots',
            foreground: '#000000',
            background: null,
            scale: 10,
            rotation: 0,
            offsetX: 0,
            offsetY: 0,
          },
        },
      ],
    },
    visible: true,
    locked: false,
  }) as VectorNode;

const docWith = (...nodes: VectorNode[]) => ({ ...createDocument('t'), nodes });

describe('unit expressions', () => {
  test('units, arithmetic, percent, junk', () => {
    expect(parseUnitExpression('10mm+5pt')).toBeCloseTo(10 * (72 / 25.4) + 5);
    expect(parseUnitExpression('(2in-3mm)/2')).toBeCloseTo((144 - 3 * (72 / 25.4)) / 2);
    expect(parseUnitExpression('50%', 200)).toBe(100);
    expect(parseUnitExpression('-3.5cm')).toBeCloseTo(-3.5 * (72 / 2.54));
    expect(parseUnitExpression('12')).toBe(12);
    expect(parseUnitExpression('abc')).toBeNull();
    expect(parseUnitExpression('10mm+')).toBeNull();
    expect(parseUnitExpression('1/0')).toBeNull();
  });
});

describe('dialog transforms', () => {
  test('rotate about Alt-click pivot, copy keeps original', () => {
    const doc = docWith(rect('a', 0, 0));
    const { document, nodeIds } = applyDialogTransform(
      doc,
      ['a'],
      { kind: 'rotate', angle: 90 },
      { pivot: { x: 0, y: 0 }, copy: true },
    );
    expect(document.nodes).toHaveLength(2);
    const copy = document.nodes.find((n) => n.id === nodeIds[0]);
    const b = nodeBounds(copy as VectorNode);
    expect(b.x).toBeCloseTo(-50);
    expect(b.y).toBeCloseTo(0);
    expect(b.width).toBeCloseTo(50);
  });
  test('reflect angle axis and reference point', () => {
    expect(referencePointCoords({ x: 10, y: 20, width: 100, height: 50 }, 8)).toEqual({
      x: 110,
      y: 70,
    });
    const doc = docWith(rect('a', 0, 0));
    const { document } = applyDialogTransform(doc, ['a'], {
      kind: 'reflect',
      axis: 'angle',
      angle: 45,
    });
    const b = nodeBounds(document.nodes[0]!);
    // Reflect across 45° through centre swaps width/height.
    expect(b.width).toBeCloseTo(50);
    expect(b.height).toBeCloseTo(100);
  });
  test('scale with strokes, shear', () => {
    const doc = docWith(rect('a', 0, 0));
    const scaled = applyDialogTransform(doc, ['a'], { kind: 'scale', scaleX: 200, scaleY: 50 });
    const b = nodeBounds(scaled.document.nodes[0]!);
    expect(b.width).toBeCloseTo(200);
    expect(b.height).toBeCloseTo(25);
    const sheared = applyDialogTransform(doc, ['a'], {
      kind: 'shear',
      angle: 45,
      axis: 'horizontal',
    });
    expect(nodeBounds(sheared.document.nodes[0]!).width).toBeGreaterThan(100);
  });
});

describe('transform each + fills only', () => {
  test('preview bounds and copy', () => {
    const doc = docWith(rect('a', 0, 0), rect('b', 200, 0));
    const preview = transformEachPreview(doc, ['a', 'b'], { rotate: 90 });
    expect(preview.bounds[0]!.width).toBeCloseTo(50);
    const { document, nodeIds } = applyTransformEach(doc, ['a', 'b'], {
      scaleX: 50,
      scaleY: 50,
      copy: true,
    });
    expect(document.nodes).toHaveLength(4);
    expect(nodeIds).toHaveLength(2);
  });
  test('pattern-only rotate leaves geometry', () => {
    const doc = docWith(rect('a', 0, 0));
    const out = transformFillsOnly(doc, ['a'], { kind: 'rotate', angle: 30 });
    const paint = out.nodes[0]!.appearance.items[0]!.paint;
    expect(paint?.type).toBe('pattern');
    if (paint?.type === 'pattern') expect(paint.rotation).toBe(30);
    expect(nodeBounds(out.nodes[0]!).width).toBeCloseTo(100);
    const gradient = transformPaintOnly(
      {
        type: 'gradient',
        gradientType: 'linear',
        angle: 0,
        aspectRatio: 1,
        stops: [],
        vector: { x1: 0, y1: 0.5, x2: 1, y2: 0.5 },
      },
      { kind: 'rotate', angle: 90 },
    );
    if (gradient.type === 'gradient') {
      expect(gradient.angle).toBe(90);
      expect(gradient.vector?.x1).toBeCloseTo(0.5);
      expect(gradient.vector?.y1).toBeCloseTo(0);
    }
  });
});

describe('free distort + hints', () => {
  test('homography corners and perspective distort', () => {
    const map = quadHomography([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 80, y: 100 },
      { x: 20, y: 100 },
    ]);
    expect(map({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(map({ x: 1, y: 1 }).x).toBeCloseTo(80);
    const doc = docWith(rect('a', 0, 0));
    const out = freeDistort(
      doc,
      ['a'],
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 80, y: 100 },
        { x: 20, y: 100 },
      ],
    );
    expect(out.nodes[0]!.kind).toBe('path');
    expect(nodeBounds(out.nodes[0]!).height).toBeCloseTo(100);
  });
  test('snap hints centre/edge', () => {
    const doc = docWith(rect('a', 0, 0), rect('b', 300, 0));
    const hints = transformSnapHints(doc, { x: 102, y: 2, width: 100, height: 50 }, ['b']);
    expect(hints.some((h) => h.axis === 'x' && Math.abs(h.position - 100) < 0.01)).toBe(true);
    expect(hints.some((h) => h.kind === 'centre' || h.kind === 'intersection')).toBe(true);
  });
});

describe('spine, repeat handles, puppet depth', () => {
  test('spine add/move/delete', () => {
    const spec = {
      spacing: 'specified-steps' as const,
      steps: 3,
      distance: 10,
      orientation: 'page' as const,
      spine: [{ closed: false, anchors: [{ point: { x: 0, y: 0 } }, { point: { x: 100, y: 0 } }] }],
    };
    const added = editBlendSpine(spec, { kind: 'add-point', at: { x: 50, y: 10 } });
    expect(added.spine![0]!.anchors).toHaveLength(3);
    expect(added.spine![0]!.anchors[1]!.point).toEqual({ x: 50, y: 10 });
    const moved = editBlendSpine(added, { kind: 'move-point', index: 1, to: { x: 50, y: 40 } });
    expect(moved.spine![0]!.anchors[1]!.point.y).toBe(40);
    expect(
      editBlendSpine(moved, { kind: 'delete-point', index: 1 }).spine![0]!.anchors,
    ).toHaveLength(2);
  });
  test('repeat handles + drag', () => {
    const bounds = { x: 0, y: 0, width: 100, height: 50 };
    const radial = {
      mode: 'radial' as const,
      count: 8,
      radius: 80,
      angle: 360,
      rows: 3,
      columns: 3,
      spacingX: 24,
      spacingY: 24,
      mirrorOffset: 0,
    };
    expect(repeatHandles(radial, bounds).map((h) => h.role)).toContain('radius');
    expect(repeatHandleDrag(radial, bounds, 'radius', { x: 50, y: 125 }).radius).toBeCloseTo(100);
    const grid = { ...radial, mode: 'grid' as const };
    expect(repeatHandleDrag(grid, bounds, 'spacing-x', { x: 140, y: 25 }).spacingX).toBe(40);
  });
  test('puppet pin order by depth', () => {
    const pins = [
      { from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, depth: 5 },
      { from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, depth: 1 },
      { from: { x: 0, y: 0 }, to: { x: 0, y: 0 } },
    ];
    expect(puppetPinOrder(pins)).toEqual([1, 2, 0]);
  });
});
