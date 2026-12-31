import { describe, expect, test } from 'bun:test';
import { arrowAdjustShape } from '@dockflow/plugin-vector/functions/illustrator/arrow-adjust-shape';
import { constrainAngle } from '@dockflow/plugin-vector/functions/illustrator/constrain-angle';
import { createShapeNode } from '@dockflow/plugin-vector/functions/illustrator/create-shape-node';
import { dragShapeBounds } from '@dockflow/plugin-vector/functions/illustrator/drag-shape-bounds';
import { expandShape } from '@dockflow/plugin-vector/functions/illustrator/expand-shape';
import {
  createDocument,
  defaultAppearance,
  flattenSubpath,
  nodeSubpaths,
  normalizeDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { shapeBounds } from '@dockflow/plugin-vector/functions/illustrator/shape-bounds';
import { shapeProperties } from '@dockflow/plugin-vector/functions/illustrator/shape-properties';
import { shapeSvgElement } from '@dockflow/plugin-vector/functions/illustrator/shape-svg-element';
import type { ShapeNode } from '@dockflow/plugin-vector/functions/illustrator/shapes';
import { exportSvg } from '@dockflow/plugin-vector/functions/illustrator/svg';
import { tildeDuplicateOffsets } from '@dockflow/plugin-vector/functions/illustrator/tilde-duplicate-offsets';
import { transformLiveShape } from '@dockflow/plugin-vector/functions/illustrator/transform-live-shape';
import { updateLiveShape } from '@dockflow/plugin-vector/functions/illustrator/update-live-shape';

let seq = 0;
const makeId = () => `shape-${++seq}`;
const area = (node: ShapeNode) => {
  const pts = flattenSubpath(nodeSubpaths(node)[0]!, 24);
  let sum = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    sum += p.x * q.y - q.x * p.y;
  });
  return Math.abs(sum / 2);
};
const shape = (spec: Parameters<typeof createShapeNode>[0]) =>
  createShapeNode(spec, defaultAppearance(), makeId) as ShapeNode;

describe('live shapes', () => {
  test('rounded rectangle per-corner radius and type', () => {
    const node = shape({
      kind: 'rounded-rectangle',
      width: 100,
      height: 100,
      cornerRadius: 50,
    });
    expect(area(node)).toBeCloseTo(Math.PI * 2500, -1);
    const mixed = shape({
      kind: 'rounded-rectangle',
      width: 100,
      height: 50,
      cornerRadii: [10, 0, 20, 5],
      cornerTypes: ['round', 'round', 'chamfer', 'inverted'],
    });
    expect(nodeSubpaths(mixed)[0]!.anchors.length).toBe(7);
    expect(shapeSvgElement(mixed)).toBeNull();
    expect(shapeSvgElement(node)).toContain('rx="50"');
  });

  test('ellipse pie wedge and full ellipse', () => {
    const pie = shape({ kind: 'ellipse', width: 80, height: 80, pieStart: 0, pieEnd: 90 });
    expect(area(pie)).toBeCloseTo((Math.PI * 1600) / 4, -1);
    expect(nodeSubpaths(pie)[0]!.anchors[0]!.point).toEqual({ x: 40, y: 40 });
    const full = shape({ kind: 'ellipse', width: 80, height: 80 });
    expect(shapeSvgElement(full)).toContain('<circle');
    const oval = shape({ kind: 'ellipse', width: 80, height: 40 });
    expect(shapeSvgElement(oval)).toContain('<ellipse');
  });

  test('polygon, star, corner radius, properties', () => {
    const polygon = shape({ kind: 'polygon', width: 100, height: 100, sides: 6 });
    expect(nodeSubpaths(polygon)[0]!.anchors.length).toBe(6);
    expect(shapeSvgElement(polygon)).toContain('<polygon');
    const star = shape({ kind: 'star', width: 100, height: 100, sides: 5, starInnerRatio: 0.4 });
    expect(nodeSubpaths(star)[0]!.anchors.length).toBe(10);
    const rounded = updateLiveShape(polygon, { cornerRadii: [8, 8, 8, 8] });
    expect(nodeSubpaths(rounded)[0]!.anchors.length).toBe(12);
    expect(shapeProperties(star).starInnerRatio).toBe(0.4);
    expect(shapeProperties(star).sides).toBe(5);
  });

  test('line length/angle dialog values', () => {
    const line = shape({ kind: 'line', x: 10, y: 10, length: 100, angle: 90 });
    expect(line.height).toBeCloseTo(100);
    expect(shapeProperties(line).length).toBeCloseTo(100);
    expect(shapeSvgElement(line)).toContain('<line');
  });

  test('arc, spiral, grids, flare generators', () => {
    const arc = createShapeNode(
      { kind: 'arc', width: 100, height: 60, angle: 90, filled: true },
      defaultAppearance(),
      makeId,
    );
    expect(arc.kind).toBe('path');
    const spiral = createShapeNode(
      { kind: 'spiral', width: 100, height: 100, decay: 80, segments: 10 },
      defaultAppearance(),
      makeId,
    );
    expect(spiral.kind).toBe('path');
    if (spiral.kind === 'path') expect(spiral.subpaths[0]!.anchors.length).toBe(161);
    const grid = createShapeNode(
      {
        kind: 'rectangular-grid',
        width: 100,
        height: 80,
        rows: 2,
        columns: 3,
        useOutsideAsFrame: true,
      },
      defaultAppearance(),
      makeId,
    );
    expect(grid.kind).toBe('group');
    if (grid.kind === 'group') expect(grid.children.length).toBe(2);
    const polar = createShapeNode(
      { kind: 'polar-grid', width: 100, height: 100, concentricDividers: 2, radialDividers: 4 },
      defaultAppearance(),
      makeId,
    );
    expect(polar.kind).toBe('group');
    const flare = createShapeNode(
      { kind: 'flare', width: 40, height: 40, haloRadius: 80, rings: 2, rays: 6 },
      defaultAppearance(),
      makeId,
    );
    expect(flare.kind).toBe('group');
    if (flare.kind === 'group') expect(flare.children.length).toBe(5);
  });

  test('drag maths: centre, constrain, angle, arrows, tilde', () => {
    expect(dragShapeBounds({ x: 50, y: 50 }, { x: 80, y: 70 }, { fromCentre: true })).toEqual({
      x: 20,
      y: 30,
      width: 60,
      height: 40,
    });
    expect(dragShapeBounds({ x: 0, y: 0 }, { x: 80, y: 30 }, { constrain: true })).toEqual({
      x: 0,
      y: 0,
      width: 80,
      height: 80,
    });
    const snapped = constrainAngle({ x: 0, y: 0 }, { x: 100, y: 10 });
    expect(snapped.y).toBeCloseTo(0);
    expect(arrowAdjustShape({ kind: 'polygon', sides: 6 }, 'up').sides).toBe(7);
    expect(
      arrowAdjustShape({ kind: 'rounded-rectangle', cornerRadius: 10 }, 'down').cornerRadius,
    ).toBe(9);
    expect(arrowAdjustShape({ kind: 'rectangular-grid', rows: 4 }, 'up').rows).toBe(5);
    expect(tildeDuplicateOffsets({ x: 100, y: 0 }, 4).map((o) => o.x)).toEqual([20, 40, 60, 80]);
  });

  test('linked radii, transform stays live, expand, bounds', () => {
    const node = shape({ kind: 'rounded-rectangle', width: 100, height: 50, cornerRadius: 10 });
    const linked = updateLiveShape(
      { ...node, live: { ...node.live, cornerRadiusLinked: true } },
      { cornerRadii: [20, 10, 10, 10] },
    );
    expect(linked.live?.cornerRadii).toEqual([20, 20, 20, 20]);
    const scaled = transformLiveShape(node, { scaleX: 2, scaleY: 2, rotate: 30, reflectX: true });
    expect(scaled.width).toBe(200);
    expect(scaled.live?.cornerRadii?.[0]).toBeCloseTo(20);
    expect(scaled.live?.rotation).toBe(30);
    const expanded = expandShape(node);
    expect(expanded.kind).toBe('path');
    expect(expanded.appearance).toEqual(node.appearance);
    expect(shapeBounds(node, 'preview', 4).width).toBe(104);
    expect(shapeBounds(node).width).toBe(100);
  });

  test('document round-trip and SVG exact elements', () => {
    const doc = createDocument();
    doc.nodes = [
      shape({ kind: 'rectangle', width: 50, height: 30 }),
      shape({ kind: 'ellipse', x: 60, width: 40, height: 40 }),
      shape({ kind: 'polygon', x: 120, width: 40, height: 40, sides: 5 }),
    ];
    const restored = normalizeDocument(JSON.parse(JSON.stringify(doc)));
    expect(restored.nodes.length).toBe(3);
    const svg = exportSvg(doc);
    expect(svg).toContain('<rect');
    expect(svg).toContain('<circle');
    expect(svg).toContain('<polygon');
  });
});
