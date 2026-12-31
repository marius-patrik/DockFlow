import { describe, expect, test } from 'bun:test';
import { applyShapeWidgetDrag } from '@dockflow/plugin-vector/functions/illustrator/apply-shape-widget-drag';
import { boundsOf } from '@dockflow/plugin-vector/functions/illustrator/bounds-of';
import { createShapeNode } from '@dockflow/plugin-vector/functions/illustrator/create-shape-node';
import { cycleShapeCornerType } from '@dockflow/plugin-vector/functions/illustrator/cycle-shape-corner-type';
import { hitShapeWidget } from '@dockflow/plugin-vector/functions/illustrator/hit-shape-widget';
import {
  defaultAppearance,
  nodeBounds,
  solidPaint,
  strokeItem,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { shapeWidgets } from '@dockflow/plugin-vector/functions/illustrator/shape-widgets';
import type { ShapeNode } from '@dockflow/plugin-vector/functions/illustrator/shapes';
import { starCreationRatio } from '@dockflow/plugin-vector/functions/illustrator/star-creation-ratio';
import { starStraightSideRatio } from '@dockflow/plugin-vector/functions/illustrator/star-straight-side-ratio';

let seq = 0;
const make = (spec: Parameters<typeof createShapeNode>[0]): ShapeNode =>
  createShapeNode(spec, defaultAppearance(), () => `n${seq++}`) as ShapeNode;
const widget = (node: ShapeNode, id: string) => {
  const found = shapeWidgets(node).find((w) => w.id === id);
  if (!found) throw new Error(`missing widget ${id}`);
  return found;
};

describe('shape widgets', () => {
  test('rect corner widgets drag per-corner radius, click cycles type', () => {
    const rect = make({ kind: 'rectangle', x: 0, y: 0, width: 100, height: 80 });
    expect(shapeWidgets(rect).filter((w) => w.kind === 'corner')).toHaveLength(4);
    const dragged = applyShapeWidgetDrag(
      rect,
      widget(rect, 'corner-1'),
      { x: 80, y: 20 },
      widget(rect, 'corner-1').point,
    );
    expect(dragged.live?.cornerRadii?.[1]).toBe(20);
    expect(dragged.live?.cornerRadii?.[0] ?? 0).toBe(0);
    const cycled = cycleShapeCornerType(dragged, 1);
    expect(cycled.live?.cornerTypes?.[1]).toBe('inverted');
    expect(cycleShapeCornerType(cycled, 1).live?.cornerTypes?.[1]).toBe('chamfer');
    expect(cycleShapeCornerType(cycleShapeCornerType(cycled, 1), 1).live?.cornerTypes?.[1]).toBe(
      'round',
    );
    // Radius clamps at half the short side.
    const maxed = applyShapeWidgetDrag(
      rect,
      widget(rect, 'corner-0'),
      { x: 500, y: 500 },
      { x: 6, y: 6 },
    );
    expect(maxed.live?.cornerRadii?.[0]).toBe(40);
  });

  test('linked radii follow a corner drag', () => {
    const rect = make({
      kind: 'rounded-rectangle',
      x: 0,
      y: 0,
      width: 100,
      height: 80,
      cornerRadius: 10,
    });
    const dragged = applyShapeWidgetDrag(
      rect,
      widget(rect, 'corner-2'),
      { x: 75, y: 55 },
      { x: 90, y: 70 },
    );
    expect(dragged.live?.cornerRadii).toEqual([25, 25, 25, 25]);
  });

  test('ellipse pie widgets set angles, Alt mirrors symmetrically', () => {
    const ellipse = make({ kind: 'ellipse', x: 0, y: 0, width: 100, height: 100 });
    const end = applyShapeWidgetDrag(
      ellipse,
      widget(ellipse, 'pie-end'),
      { x: 50, y: 100 },
      { x: 100, y: 50 },
    );
    expect(end.live?.pieEnd).toBeCloseTo(90);
    expect(end.live?.pieStart).toBe(0);
    const mirrored = applyShapeWidgetDrag(
      ellipse,
      widget(ellipse, 'pie-end'),
      { x: 50, y: 100 },
      { x: 100, y: 50 },
      { alt: true },
    );
    expect(mirrored.live?.pieEnd).toBeCloseTo(90);
    expect(mirrored.live?.pieStart).toBeCloseTo(270);
  });

  test('polygon side-count and corner-radius widgets', () => {
    const polygon = make({ kind: 'polygon', x: 0, y: 0, width: 100, height: 100, sides: 6 });
    const sides = applyShapeWidgetDrag(
      polygon,
      widget(polygon, 'polygon-sides'),
      { x: 50, y: -30 },
      widget(polygon, 'polygon-sides').point,
    );
    expect(sides.sides).toBe(8);
    const radius = applyShapeWidgetDrag(
      polygon,
      widget(polygon, 'polygon-radius'),
      { x: 50, y: 12 },
      { x: 50, y: 0 },
    );
    expect(radius.live?.cornerRadii?.[0]).toBe(12);
  });

  test('star inner widget drags ratio, Alt snaps straight sides', () => {
    const star = make({
      kind: 'star',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      sides: 5,
      starInnerRatio: 0.5,
    });
    const inner = applyShapeWidgetDrag(
      star,
      widget(star, 'star-inner'),
      { x: 50, y: 20 },
      widget(star, 'star-inner').point,
    );
    expect(inner.live?.starInnerRatio).toBeCloseTo(0.6);
    const straight = applyShapeWidgetDrag(
      star,
      widget(star, 'star-inner'),
      { x: 50, y: 20 },
      widget(star, 'star-inner').point,
      { alt: true },
    );
    expect(straight.live?.starInnerRatio).toBeCloseTo(starStraightSideRatio(5));
    expect(starCreationRatio(5, { alt: true })).toBeCloseTo(Math.cos(Math.PI / 5));
    expect(
      starCreationRatio(5, {
        ctrl: true,
        centre: { x: 50, y: 50 },
        outerRadius: 50,
        point: { x: 50, y: 25 },
      }),
    ).toBeCloseTo(0.5);
  });

  test('line endpoint widgets set length/angle, Shift constrains', () => {
    const line = make({ kind: 'line', x: 0, y: 0, width: 100, height: 0 });
    const moved = applyShapeWidgetDrag(
      line,
      widget(line, 'line-end'),
      { x: 60, y: 80 },
      { x: 100, y: 0 },
    );
    expect(Math.hypot(moved.width, moved.height)).toBeCloseTo(100);
    const constrained = applyShapeWidgetDrag(
      line,
      widget(line, 'line-end'),
      { x: 90, y: 30 },
      { x: 100, y: 0 },
      { shift: true },
    );
    expect(constrained.height).toBeCloseTo(0);
    const startMoved = applyShapeWidgetDrag(
      line,
      widget(line, 'line-start'),
      { x: -20, y: 10 },
      { x: 0, y: 0 },
    );
    expect(startMoved.x).toBe(-20);
    expect(startMoved.width).toBe(120);
  });

  test('transform widgets scale, Shift proportional, Alt from centre, flip', () => {
    const rect = make({
      kind: 'rounded-rectangle',
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      cornerRadius: 10,
    });
    const scaled = applyShapeWidgetDrag(
      rect,
      widget(rect, 'transform-se'),
      { x: 200, y: 50 },
      { x: 100, y: 50 },
    );
    expect(scaled.width).toBe(200);
    expect(scaled.height).toBe(50);
    expect(scaled.live?.cornerRadii?.[0]).toBeCloseTo(10 * Math.SQRT2);
    const proportional = applyShapeWidgetDrag(
      rect,
      widget(rect, 'transform-se'),
      { x: 200, y: 60 },
      { x: 100, y: 50 },
      { shift: true },
    );
    expect(proportional.width).toBe(200);
    expect(proportional.height).toBe(100);
    const centred = applyShapeWidgetDrag(
      rect,
      widget(rect, 'transform-e'),
      { x: 150, y: 25 },
      { x: 100, y: 25 },
      { alt: true },
    );
    expect(centred.width).toBe(200);
    expect(centred.x).toBe(-50);
    const flipped = applyShapeWidgetDrag(
      rect,
      widget(rect, 'transform-e'),
      { x: -50, y: 25 },
      { x: 100, y: 25 },
    );
    expect(flipped.width).toBe(50);
    expect(flipped.x).toBe(-50);
  });

  test('hit test prefers live widgets and respects tolerance', () => {
    const rect = make({ kind: 'rectangle', x: 0, y: 0, width: 100, height: 80 });
    expect(hitShapeWidget(rect, { x: 6, y: 6 }, 8)?.kind).toBe('corner');
    expect(hitShapeWidget(rect, { x: 50, y: 40 }, 4)).toBeUndefined();
  });

  test('preview bounds pad by half the widest visible stroke', () => {
    const rect = make({ kind: 'rectangle', x: 10, y: 10, width: 100, height: 80 });
    rect.appearance = {
      ...rect.appearance,
      items: [...rect.appearance.items, strokeItem(solidPaint('#000000'), 10)],
    };
    expect(nodeBounds(rect).x).toBeCloseTo(10);
    expect(nodeBounds(rect).width).toBeCloseTo(100);
    expect(nodeBounds(rect, 'preview').x).toBeCloseTo(5);
    expect(nodeBounds(rect, 'preview').width).toBeCloseTo(110);
    expect(boundsOf([rect], 'preview')).toEqual({ x: 5, y: 5, width: 110, height: 90 });
    expect(boundsOf([rect])?.width).toBeCloseTo(100);
  });
});
