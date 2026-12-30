import { describe, expect, test } from 'bun:test';
import { activateComponent } from '../../../packages/client/src/lib/cad/activate-component';
import { addBody } from '../../../packages/client/src/lib/cad/add-body';
import { appendFeature } from '../../../packages/client/src/lib/cad/append-feature';
import { assignBodyMaterial } from '../../../packages/client/src/lib/cad/assign-body-material';
import { bodiesForComponent } from '../../../packages/client/src/lib/cad/bodies-for-component';
import { bodyProperties } from '../../../packages/client/src/lib/cad/body-properties';
import { componentFromBody } from '../../../packages/client/src/lib/cad/component-from-body';
import { componentOriginPlanes } from '../../../packages/client/src/lib/cad/component-origin-planes';
import { componentToBody } from '../../../packages/client/src/lib/cad/component-to-body';
import { createRigidGroup } from '../../../packages/client/src/lib/cad/create-rigid-group';
import { evaluateAssembly } from '../../../packages/client/src/lib/cad/evaluate-assembly';
import { groundComponent } from '../../../packages/client/src/lib/cad/ground-component';
import { moveRigidGroup } from '../../../packages/client/src/lib/cad/move-rigid-group';
import { reconcileBodies } from '../../../packages/client/src/lib/cad/reconcile-bodies';
import { renameBody } from '../../../packages/client/src/lib/cad/rename-body';
import { setComponentOrigin } from '../../../packages/client/src/lib/cad/set-component-origin';
import { stampNewFeatures } from '../../../packages/client/src/lib/cad/stamp-new-features';
import { timelineEntries } from '../../../packages/client/src/lib/cad/timeline-entries';
import { validateBodies } from '../../../packages/client/src/lib/cad/validate-bodies';
import type { CadDesign, CadKernelBody } from '../../../packages/client/src/lib/cad-types';

const box = (id: string, x: number) => ({
  id,
  kind: 'primitive' as const,
  name: id,
  shape: 'box' as const,
  size: [10, 10, 10] as [number, number, number],
  origin: [x, 0, 5] as [number, number, number],
  operation: 'new' as const,
});

const kernelBody = (index: number, volume: number, cx: number): CadKernelBody => ({
  index,
  kind: 'solid',
  mass: {
    volume,
    area: 600,
    centroid: [cx, 0, 5],
    inertia: [16666.7, 16666.7, 16666.7],
    bbox: { min: [cx - 5, -5, 0], max: [cx + 5, 5, 10] },
  },
});

const base = (): CadDesign => ({
  version: 1,
  units: 'mm',
  features: [box('a', 0), box('b', 50)],
  bodies: [
    { id: 'body-a', name: 'Bracket', featureIds: ['a'] },
    { id: 'body-b', name: 'Spacer', featureIds: ['b'], materialId: 'steel-mild' },
  ],
  componentDefinitions: [
    { id: 'def-plate', name: 'Plate', features: [box('p', 0)] },
    { id: 'def-post', name: 'Post', features: [box('q', 0)] },
  ],
  components: [
    {
      id: 'plate-1',
      name: 'Plate:1',
      definitionId: 'def-plate',
      transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
    },
    {
      id: 'post-1',
      name: 'Post:1',
      definitionId: 'def-post',
      transform: { translation: [30, 0, 0], rotation: [0, 0, 90] },
    },
  ],
});

describe('cad bodies & components (§4)', () => {
  test('multiple bodies per component reconcile with kernel solids + per-body material mass', () => {
    const design = assignBodyMaterial(base(), 'body-a', 'aluminium-6061');
    const rows = reconcileBodies(design, [kernelBody(0, 1000, 0), kernelBody(1, 1000, 50)]);
    expect(rows.map((row) => row.name)).toEqual(['Bracket', 'Spacer']);
    // 1000 mm³ = 1 cm³; aluminium 2.7 g/cm³, mild steel 7.85 g/cm³.
    expect(rows[0]?.massGrams).toBeCloseTo(2.7, 6);
    expect(rows[1]?.massGrams).toBeCloseTo(7.85, 6);
    const props = bodyProperties(rows[1] as never);
    expect(props.volumeMm3).toBe(1000);
    expect(props.centroid).toEqual([50, 0, 5]);
    expect(props.inertiaMm5[0]).toBeCloseTo(16666.7, 1);
    // Extra kernel solids synthesise records; extra metadata survives.
    const grown = reconcileBodies(design, [
      kernelBody(0, 1000, 0),
      kernelBody(1, 1000, 50),
      kernelBody(2, 500, 90),
    ]);
    expect(grown[2]?.name).toBe('Body3');
    expect(reconcileBodies(design, [kernelBody(0, 1000, 0)])[1]?.massGrams).toBeNull();
  });

  test('rename, add, validation diagnostics', () => {
    const renamed = renameBody(base(), 'body-a', '  Mount  ');
    expect(bodiesForComponent(renamed)[0]?.name).toBe('Mount');
    const added = addBody(renamed, { id: 'body-c', name: 'Mount', componentId: 'plate-1' });
    expect(bodiesForComponent(added.document, 'plate-1')).toHaveLength(1);
    expect(() => addBody(added.document, { id: 'body-c', name: 'Dupe' })).toThrow('duplicate');
    expect(() => assignBodyMaterial(base(), 'body-a', 'unobtanium')).toThrow('unknown');
    const broken: CadDesign = {
      ...base(),
      bodies: [
        { id: 'x', name: 'Same', componentId: 'ghost', materialId: 'nope', featureIds: ['gone'] },
        { id: 'y', name: 'same' },
        { id: 'z', name: 'Same' },
      ],
      activeComponentId: 'ghost',
    };
    const diagnostics = validateBodies(broken).join('\n');
    expect(diagnostics).toContain('missing component ghost');
    expect(diagnostics).toContain('missing material nope');
    expect(diagnostics).toContain('missing feature gone');
    expect(diagnostics).toContain('duplicate body name Same');
    expect(diagnostics).toContain('active component ghost');
  });

  test('new component from body moves its features; reverse dissolves back', () => {
    const converted = componentFromBody(base(), 'body-a', {
      definitionId: 'def-bracket',
      instanceId: 'bracket-1',
      name: 'Bracket',
    });
    expect(converted.movedFeatureIds).toEqual(['a']);
    expect(converted.document.features.map((feature) => feature.id)).toEqual(['b']);
    const definition = converted.document.componentDefinitions?.find(
      (entry) => entry.id === 'def-bracket',
    );
    expect(definition?.features?.[0]?.componentId).toBe('bracket-1');
    expect(converted.document.bodies?.find((body) => body.id === 'body-a')?.componentId).toBe(
      'bracket-1',
    );

    const back = componentToBody(converted.document, 'bracket-1');
    expect(back.document.features.map((feature) => feature.id).sort()).toEqual(['a', 'b']);
    expect(back.document.components?.some((entry) => entry.id === 'bracket-1')).toBe(false);
    expect(back.document.bodies?.find((body) => body.id === 'body-a')?.componentId).toBeUndefined();
  });

  test('activate component: appended + panel-added features land in its timeline', () => {
    const active = activateComponent(base(), 'plate-1');
    const appended = appendFeature(active, box('c', 90));
    expect(appended.feature.componentId).toBe('plate-1');
    const stamped = stampNewFeatures(active, {
      ...active,
      features: [...active.features, box('d', 120)],
    });
    expect(stamped.features.at(-1)?.componentId).toBe('plate-1');
    const entries = timelineEntries(stamped, 'plate-1').map((entry) => entry.id);
    expect(entries).toContain('d');
    expect(
      timelineEntries(stamped)
        .map((entry) => entry.id)
        .filter((id) => id === 'd'),
    ).toEqual([]);
    expect(activateComponent(active, 'root').activeComponentId).toBeUndefined();
    expect(() => activateComponent(base(), 'ghost')).toThrow('unknown');
  });

  test('ground component snaps to origin and blocks rigid-group move', () => {
    const grounded = groundComponent(base(), 'post-1', true, true);
    const post = grounded.components?.find((entry) => entry.id === 'post-1');
    expect(post?.grounded).toBe(true);
    expect(post?.transform).toEqual({ translation: [0, 0, 0], rotation: [0, 0, 0] });

    const grouped = createRigidGroup(grounded, {
      id: 'g1',
      name: 'Frame',
      instanceIds: ['plate-1', 'post-1'],
    }).document;
    expect(() =>
      moveRigidGroup(grouped, 'g1', { translation: [10, 0, 0], rotation: [0, 0, 0] }),
    ).toThrow('grounded');
  });

  test('rigid group move preserves relative placement and rotation', () => {
    const grouped = createRigidGroup(base(), {
      id: 'g1',
      name: 'Frame',
      instanceIds: ['plate-1', 'post-1', 'plate-1'],
    }).document;
    const moved = moveRigidGroup(grouped, 'g1', {
      translation: [10, 5, 0],
      rotation: [0, 0, 0],
    }).document;
    const plate = moved.components?.find((entry) => entry.id === 'plate-1');
    const post = moved.components?.find((entry) => entry.id === 'post-1');
    expect(plate?.transform.translation).toEqual([10, 5, 0]);
    expect(post?.transform.translation).toEqual([40, 5, 0]);
    expect(post?.transform.rotation[2]).toBeCloseTo(90, 6);
    expect(() =>
      createRigidGroup(base(), { id: 'g2', name: 'Solo', instanceIds: ['plate-1'] }),
    ).toThrow('at least two');
  });

  test('component origin planes/axes independent of root; assembly applies origin', () => {
    const design = setComponentOrigin(base(), 'def-plate', {
      translation: [100, 0, 0],
      rotation: [0, 0, 90],
    });
    const planes = componentOriginPlanes(design, 'def-plate');
    expect(planes.independent).toBe(true);
    expect(planes.origin).toEqual([100, 0, 0]);
    expect(planes.axes.x[1]).toBeCloseTo(1, 9);
    expect(planes.planes.map((plane) => plane.name)).toEqual(['XY', 'XZ', 'YZ']);
    const placed = componentOriginPlanes(design, 'def-plate', 'plate-1');
    expect(placed.origin).toEqual([100, 0, 0]);
    // Placed geometry matrix carries the origin offset.
    const evaluation = evaluateAssembly(design);
    const plate = evaluation.instances.find((entry) => entry.instance.id === 'plate-1');
    expect(plate?.matrix[3]).toBeCloseTo(100, 9);
    const cleared = setComponentOrigin(design, 'def-plate', null);
    expect(componentOriginPlanes(cleared, 'def-plate').independent).toBe(false);
  });
});
