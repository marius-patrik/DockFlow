import { describe, expect, test } from 'bun:test';
import { centrelineAxes } from '../../../packages/client/src/lib/cad/centreline-axes';
import { explodeSketchText } from '../../../packages/client/src/lib/cad/explode-sketch-text';
import { importCurvesIntoSketch } from '../../../packages/client/src/lib/cad/import-curves-into-sketch';
import { intersectMeshWithSketch } from '../../../packages/client/src/lib/cad/intersect-mesh-with-sketch';
import { profileEntities } from '../../../packages/client/src/lib/cad/profile-entities';
import { projectToSketch } from '../../../packages/client/src/lib/cad/project-to-sketch';
import { resolveSketchFrame } from '../../../packages/client/src/lib/cad/resolve-sketch-frame';
import { setEntityRole } from '../../../packages/client/src/lib/cad/set-entity-role';
import { sketchHealth } from '../../../packages/client/src/lib/cad/sketch-geometry';
import { sketchLifecycle } from '../../../packages/client/src/lib/cad/sketch-lifecycle';
import { sketchPointToWorld } from '../../../packages/client/src/lib/cad/sketch-point-to-world';
import { sketchesByComponent } from '../../../packages/client/src/lib/cad/sketches-by-component';
import { worldPointToSketch } from '../../../packages/client/src/lib/cad/world-point-to-sketch';
import { type CadSketchEntity, defaultCadDesign } from '../../../packages/client/src/lib/cad-types';

const rect: CadSketchEntity[] = [
  { type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 },
  { type: 'line', x1: 10, y1: 0, x2: 10, y2: 10 },
  { type: 'line', x1: 10, y1: 10, x2: 0, y2: 10 },
  { type: 'line', x1: 0, y1: 10, x2: 0, y2: 0 },
];

describe('cad sketch planes (slice 26)', () => {
  test('origin planes, planar face, tangent cylinder, orientation', () => {
    const xz = resolveSketchFrame({ plane: 'XZ' });
    expect(xz.normal).toEqual([0, 1, 0]);
    expect(sketchPointToWorld(xz, [3, 4])).toEqual([3, 0, -4]);
    expect(worldPointToSketch(xz, [3, 9, -4])).toEqual([3, 4]);

    const top = resolveSketchFrame({
      plane: 'XY',
      host: { kind: 'planar-face', face: 'top', offset: 12 },
    });
    expect(top.origin).toEqual([0, 0, 12]);
    const bottom = resolveSketchFrame({
      plane: 'XY',
      host: { kind: 'planar-face', face: 'bottom', offset: 0 },
    });
    expect(bottom.normal).toEqual([0, 0, -1]);

    const tangent = resolveSketchFrame({
      plane: 'XY',
      host: { kind: 'tangent-cylinder', centre: [0, 0], radius: 20, angleDeg: 90 },
    });
    expect(tangent.origin[0]).toBeCloseTo(0);
    expect(tangent.origin[1]).toBeCloseTo(20);
    expect(tangent.normal[1]).toBeCloseTo(1);
    expect(tangent.yAxis).toEqual([0, 0, 1]);

    const flipped = resolveSketchFrame({ plane: 'XY', orientation: { flipNormal: true } });
    expect(flipped.normal).toEqual([0, 0, -1]);
    const swapped = resolveSketchFrame({ plane: 'XY', orientation: { swapAxes: true } });
    expect(swapped.xAxis).toEqual([0, 1, 0]);
    expect(swapped.normal).toEqual([0, 0, -1]);

    const construction = resolveSketchFrame(
      { plane: 'XY', planeId: 'plane-1' },
      {
        'plane-1': {
          origin: [0, 0, 5],
          xAxis: [1, 0, 0],
          yAxis: [0, 1, 0],
          normal: [0, 0, 1],
          hostKind: 'construction',
        },
      },
    );
    expect(construction.origin).toEqual([0, 0, 5]);
    // Junk host falls back instead of crashing.
    expect(resolveSketchFrame({ plane: 'XY', host: { kind: 'nope' } as never }).normal).toEqual([
      0, 0, 1,
    ]);
  });

  test('lifecycle: create per component, rename, redefine, auto-hide', () => {
    let design = defaultCadDesign();
    design = sketchLifecycle(design, {
      op: 'create',
      id: 'sketch-2',
      name: 'Side',
      host: { kind: 'origin', plane: 'YZ' },
      componentId: 'comp-1',
    });
    design = sketchLifecycle(design, { op: 'rename', sketchId: 'sketch-2', name: 'Side profile' });
    design = sketchLifecycle(design, {
      op: 'redefine-host',
      sketchId: 'sketch-2',
      host: { kind: 'tangent-cylinder', centre: [0, 0], radius: 15, angleDeg: 0 },
    });
    const sketch = design.features.find((f) => f.id === 'sketch-2');
    expect(sketch?.kind).toBe('sketch');
    if (sketch?.kind === 'sketch') {
      expect(sketch.name).toBe('Side profile');
      expect(sketch.host?.kind).toBe('tangent-cylinder');
      expect(sketch.componentId).toBe('comp-1');
    }
    const groups = sketchesByComponent(design);
    expect(groups).toHaveLength(2);
    design = sketchLifecycle(design, { op: 'auto-hide-consumed' });
    const first = design.features.find((f) => f.id === 'sketch-1');
    if (first?.kind === 'sketch') expect(first.visible).toBe(false);
    const second = design.features.find((f) => f.id === 'sketch-2');
    if (second?.kind === 'sketch') expect(second.visible).toBe(true);
  });

  test('roles exclude construction/centreline/reference from profiles', () => {
    const withAxis = [...rect, { type: 'line', x1: -5, y1: 5, x2: 15, y2: 5 } as CadSketchEntity];
    const roled = setEntityRole(withAxis, 'centreline', [4]);
    expect(profileEntities(roled)).toHaveLength(4);
    expect(centrelineAxes(roled)).toEqual([{ index: 4, a: [-5, 5], b: [15, 5] }]);
    const health = sketchHealth(roled);
    expect(health.profiles).toHaveLength(1);
    expect(health.profiles[0]?.closed).toBe(true);
    expect(health.profiles[0]?.area).toBeCloseTo(100);
    expect(setEntityRole(roled, 'normal')[4]?.role).toBeUndefined();
  });

  test('text explodes straight, aligned, bold/italic, and on a path', () => {
    const straight = explodeSketchText({
      id: 't1',
      text: 'A1',
      x: 0,
      y: 0,
      height: 6,
      font: 'stroke',
      align: 'left',
    });
    expect(straight.length).toBe(6);
    const xs = straight.flatMap((e) => (e.type === 'line' ? [e.x1, e.x2] : []));
    expect(Math.min(...xs)).toBeCloseTo(0);
    expect(Math.max(...xs)).toBeGreaterThanOrEqual(9);

    const centred = explodeSketchText({
      id: 't2',
      text: 'A',
      x: 0,
      y: 0,
      height: 6,
      font: 'stroke',
      align: 'centre',
      bold: true,
      italic: true,
    });
    expect(centred.length).toBe(6);
    const cxs = centred.flatMap((e) => (e.type === 'line' ? [e.x1, e.x2] : []));
    expect(Math.min(...cxs)).toBeLessThan(0);

    const onCircle = explodeSketchText(
      { id: 't3', text: 'HI', x: 0, y: 0, height: 4, font: 'stroke', align: 'centre' },
      { type: 'circle', cx: 0, cy: 0, r: 30 },
    );
    expect(onCircle.length).toBe(6);
    for (const e of onCircle) {
      if (e.type !== 'line') continue;
      // Glyphs sit on/above the path radius, never far inside it.
      expect(Math.hypot(e.x1, e.y1)).toBeGreaterThan(28);
    }
    // Diacritics fold, unknown chars box instead of crashing.
    expect(
      explodeSketchText({
        id: 't4',
        text: 'Č€',
        x: 0,
        y: 0,
        height: 6,
        font: 'stroke',
        align: 'left',
      }).length,
    ).toBe(11);
  });

  test('project 3D geometry and intersect mesh with the plane', () => {
    const frame = resolveSketchFrame({ plane: 'XY' });
    const projected = projectToSketch(frame, [
      { id: 'p1', kind: 'point', points: [[3, 4, 9]] },
      {
        id: 'l1',
        kind: 'polyline',
        points: [
          [0, 0, 5],
          [10, 0, 5],
          [10, 10, 5],
        ],
      },
    ]);
    expect(projected.points).toEqual([{ id: 'p1-0', x: 3, y: 4, role: 'reference' }]);
    expect(projected.entities).toHaveLength(2);
    expect(projected.entities[0]?.role).toBe('reference');

    // Cube 0..10, section at z=5 via an offset planar-face host.
    const positions = [
      0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10,
    ];
    const indices = [
      0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3,
      7, 4, 3, 4, 0,
    ];
    const sectionFrame = resolveSketchFrame({
      plane: 'XY',
      host: { kind: 'planar-face', face: 'top', offset: 5 },
    });
    const section = intersectMeshWithSketch(sectionFrame, positions, indices);
    expect(section.length).toBe(8);
    for (const e of section) {
      if (e.type !== 'line') continue;
      expect(e.x1).toBeGreaterThanOrEqual(-0.001);
      expect(e.x1).toBeLessThanOrEqual(10.001);
    }
  });

  test('DXF/SVG curves import into the sketch', () => {
    const dxf = [
      '0',
      'SECTION',
      '2',
      'ENTITIES',
      '0',
      'LINE',
      '8',
      '0',
      '10',
      '0',
      '20',
      '0',
      '11',
      '10',
      '21',
      '0',
      '0',
      'CIRCLE',
      '8',
      '0',
      '10',
      '5',
      '20',
      '5',
      '40',
      '3',
      '0',
      'ENDSEC',
      '0',
      'EOF',
    ].join('\n');
    const fromDxf = importCurvesIntoSketch('dxf', dxf);
    expect(fromDxf.entities.length).toBeGreaterThanOrEqual(2);

    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="40" height="20"/><circle cx="50" cy="50" r="10"/></svg>';
    const fromSvg = importCurvesIntoSketch('svg', svg);
    expect(fromSvg.entities.length).toBeGreaterThanOrEqual(2);
    expect(fromSvg.layers.length).toBeGreaterThanOrEqual(1);
  });
});
