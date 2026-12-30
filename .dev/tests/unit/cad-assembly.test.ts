import { describe, expect, test } from 'bun:test';
import { applyMatrix } from '../../../packages/client/src/lib/cad/apply-matrix';
import { evaluateAssembly } from '../../../packages/client/src/lib/cad/evaluate-assembly';
import { explodeAssembly } from '../../../packages/client/src/lib/cad/explode-assembly';
import { jointMotionMatrix } from '../../../packages/client/src/lib/cad/joint-motion-matrix';
import type { CadDesign } from '../../../packages/client/src/lib/cad-types';

const box = (id: string) => ({
  id,
  kind: 'primitive' as const,
  name: id,
  shape: 'box' as const,
  size: [10, 10, 10] as [number, number, number],
  origin: [0, 0, 0] as [number, number, number],
  operation: 'new' as const,
});

function design(): CadDesign {
  return {
    version: 1,
    units: 'mm',
    features: [],
    componentDefinitions: [
      { id: 'plate', name: 'Plate', features: [box('plate-body')] },
      { id: 'arm', name: 'Arm', features: [box('arm-body')] },
    ],
    components: [
      {
        id: 'base',
        name: 'Base',
        definitionId: 'plate',
        transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
        grounded: true,
      },
      {
        id: 'arm-1',
        name: 'Arm:1',
        definitionId: 'arm',
        parentId: 'base',
        transform: { translation: [20, 0, 0], rotation: [0, 0, 0] },
      },
      {
        id: 'arm-2',
        name: 'Arm:2',
        definitionId: 'arm',
        parentId: 'base',
        transform: { translation: [40, 0, 0], rotation: [0, 0, 0] },
      },
      {
        id: 'ghost',
        name: 'Reference',
        definitionId: 'plate',
        transform: { translation: [0, 50, 0], rotation: [0, 0, 0] },
        phantom: true,
      },
      {
        id: 'hidden',
        name: 'Hidden',
        definitionId: 'arm',
        transform: { translation: [0, 90, 0], rotation: [0, 0, 0] },
        suppressed: true,
      },
    ],
    joints: [
      {
        id: 'hinge',
        name: 'Hinge',
        type: 'revolute',
        parentInstanceId: 'base',
        childInstanceId: 'arm-1',
        origin: [0, 0, 0],
        axis: [0, 0, 1],
        offset: { translation: [20, 0, 0], rotation: [0, 0, 0] },
        values: [90, 0, 0],
        limits: [{ min: -45, max: 120, rest: 0 }],
      },
    ],
  };
}

describe('cad assembly', () => {
  test('revolute joint rotates child about origin; hierarchy + BOM + phantom', () => {
    const evaluation = evaluateAssembly(design());
    const arm = evaluation.instances.find((entry) => entry.instance.id === 'arm-1');
    expect(arm).toBeDefined();
    const origin = applyMatrix(arm!.matrix, [0, 0, 0]);
    expect(origin[0]).toBeCloseTo(0, 9);
    expect(origin[1]).toBeCloseTo(20, 9);
    expect(evaluation.instances.map((entry) => entry.instance.id).sort()).toEqual([
      'arm-1',
      'arm-2',
      'base',
      'ghost',
    ]);
    expect(evaluation.bom).toEqual([
      { definitionId: 'plate', name: 'Plate', quantity: 1, paths: ['Base'] },
      {
        definitionId: 'arm',
        name: 'Arm',
        quantity: 2,
        paths: ['Base / Arm:1', 'Base / Arm:2'],
      },
    ]);
    expect(evaluation.diagnostics).toEqual([]);
  });

  test('limits clamp, motion link couples, over-constraint diagnosed', () => {
    const doc = design();
    doc.joints = [
      ...(doc.joints ?? []),
      {
        id: 'slide',
        name: 'Slide',
        type: 'slider',
        parentInstanceId: 'base',
        childInstanceId: 'arm-2',
        origin: [0, 0, 0],
        axis: [1, 0, 0],
        offset: { translation: [40, 0, 0], rotation: [0, 0, 0] },
        values: [0, 0, 0],
        limits: [{ min: 0, max: 10, rest: 0 }],
      },
      {
        id: 'extra',
        name: 'Extra',
        type: 'rigid',
        parentInstanceId: 'base',
        childInstanceId: 'arm-2',
        origin: [0, 0, 0],
        axis: [0, 0, 1],
        offset: { translation: [40, 0, 0], rotation: [0, 0, 0] },
        values: [0, 0, 0],
      },
    ];
    doc.motionLinks = [{ id: 'link', driverJointId: 'hinge', drivenJointId: 'slide', ratio: 0.5 }];
    const evaluation = evaluateAssembly(doc);
    const slide = evaluation.joints.find((state) => state.joint.id === 'slide');
    expect(slide?.values[0]).toBe(10); // 90 * 0.5 = 45, clamped to max 10
    expect(slide?.clamped).toBe(true);
    expect(evaluation.diagnostics.join(' ')).toContain('over-constrained');
  });

  test('all joint types produce finite motion; explode moves outward', () => {
    const base = design().joints?.[0];
    if (!base) throw new Error('fixture joint missing');
    for (const type of [
      'rigid',
      'revolute',
      'slider',
      'cylindrical',
      'pin-slot',
      'planar',
      'ball',
    ] as const) {
      const matrix = jointMotionMatrix({ ...base, type, slotDirection: [1, 0, 0] }, [30, 5, 10]);
      expect(matrix.every(Number.isFinite)).toBe(true);
    }
    const evaluation = evaluateAssembly(design());
    const exploded = explodeAssembly(evaluation, 1);
    const arm2 = applyMatrix(exploded['arm-2']!, [0, 0, 0]);
    expect(Math.abs(arm2[0])).toBeGreaterThan(40);
  });
});
