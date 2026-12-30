import { describe, expect, test } from 'bun:test';
import { applyMetaballOperator } from '../../../packages/client/src/lib/blender/apply-metaball-operator';
import { defaultMetaball } from '../../../packages/client/src/lib/blender/default-metaball';
import { defaultMetaballElement } from '../../../packages/client/src/lib/blender/default-metaball-element';
import { evaluateMetaballFamilyMesh } from '../../../packages/client/src/lib/blender/evaluate-metaball-family-mesh';
import { evaluateMetaballMesh } from '../../../packages/client/src/lib/blender/evaluate-metaball-mesh';
import { metaballElementField } from '../../../packages/client/src/lib/blender/metaball-element-field';
import { metaballFamily } from '../../../packages/client/src/lib/blender/metaball-family';
import { metaballField } from '../../../packages/client/src/lib/blender/metaball-field';
import { metaballStatistics } from '../../../packages/client/src/lib/blender/metaball-statistics';
import type {
  BlenderObject,
  BlenderSceneDocument,
} from '../../../packages/client/src/lib/blender/scene-types';
import { identityTransform } from '../../../packages/client/src/lib/blender/scene-types';

const analyticBallRadius = Math.sqrt(1 - Math.sqrt(0.6)); // threshold .6, stiffness 2

function manifold(mesh: { vertices: unknown[]; faces: number[][] }): boolean {
  const edges = new Map<string, number>();
  for (const face of mesh.faces) {
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  return [...edges.values()].every((count) => count === 2);
}

describe('metaball field', () => {
  test('single ball field is 1 at centre and 0 at the influence radius', () => {
    const element = defaultMetaballElement('ball');
    expect(metaballElementField(element, [0, 0, 0])).toBeCloseTo(1);
    expect(metaballElementField(element, [1, 0, 0])).toBe(0);
    expect(metaballElementField(element, [2, 0, 0])).toBe(0);
    // Isosurface radius solves (1-q^2)^2 = 0.6.
    expect(metaballElementField(element, [analyticBallRadius, 0, 0])).toBeCloseTo(0.6, 6);
  }, 30000);

  test('negative elements subtract', () => {
    const positive = defaultMetaballElement('ball');
    const negative = { ...defaultMetaballElement('ball', [0.3, 0, 0]), negative: true };
    expect(metaballField([positive, negative], [0, 0, 0])).toBeLessThan(
      metaballField([positive], [0, 0, 0]),
    );
  }, 30000);
});

describe('metaball polygonisation', () => {
  test('single ball is a manifold sphere of analytic volume', () => {
    const metaball = { ...defaultMetaball(), resolution: 0.05 };
    const mesh = evaluateMetaballMesh(metaball);
    expect(mesh).not.toBeNull();
    expect(manifold(mesh as never)).toBe(true);
    const statistics = metaballStatistics(metaball);
    const analytic = (4 / 3) * Math.PI * analyticBallRadius ** 3;
    expect(statistics.volume).toBeGreaterThan(0);
    expect(Math.abs(statistics.volume - analytic) / analytic).toBeLessThan(0.08);
    const maxRadius = Math.max(...(mesh?.vertices.map((v) => Math.hypot(v[0], v[1], v[2])) ?? []));
    expect(Math.abs(maxRadius - analyticBallRadius)).toBeLessThan(0.05);
  }, 30000);

  test('two close balls blend into one larger manifold surface', () => {
    const single = metaballStatistics({ ...defaultMetaball(), resolution: 0.05 });
    const pair = {
      ...defaultMetaball(),
      resolution: 0.05,
      elements: [
        defaultMetaballElement('ball', [-0.35, 0, 0]),
        defaultMetaballElement('ball', [0.35, 0, 0]),
      ],
    };
    const mesh = evaluateMetaballMesh(pair);
    expect(mesh).not.toBeNull();
    expect(manifold(mesh as never)).toBe(true);
    const statistics = metaballStatistics(pair);
    expect(statistics.volume).toBeGreaterThan(single.volume * 1.4);
    // The bridge midpoint is inside the field.
    expect(metaballField(pair.elements, [0, 0, 0])).toBeGreaterThan(pair.threshold);
  }, 30000);

  test('a negative element carves volume away', () => {
    const carved = {
      ...defaultMetaball(),
      resolution: 0.05,
      elements: [
        defaultMetaballElement('ball'),
        { ...defaultMetaballElement('ball', [0.35, 0, 0]), negative: true },
      ],
    };
    const plain = metaballStatistics({ ...defaultMetaball(), resolution: 0.05 });
    expect(metaballStatistics(carved).volume).toBeLessThan(plain.volume * 0.85);
  }, 30000);

  test('capsule, plane, ellipsoid and cube elements polygonise', () => {
    const expectedFaces = { capsule: 8528, plane: 16880, ellipsoid: 2048, cube: 18696 } as const;
    for (const type of ['capsule', 'plane', 'ellipsoid', 'cube'] as const) {
      const metaball = { ...defaultMetaball(type), resolution: 0.08 };
      const mesh = evaluateMetaballMesh(metaball);
      expect(mesh?.faces.length ?? 0).toBe(expectedFaces[type]);
      expect(manifold(mesh as never)).toBe(true);
      expect(metaballStatistics(metaball).volume).toBeGreaterThan(0);
    }
    // Capsule is longer along Z than across.
    const capsule = evaluateMetaballMesh({ ...defaultMetaball('capsule'), resolution: 0.08 });
    const zs = capsule?.vertices.map((v) => v[2]) ?? [];
    const xs = capsule?.vertices.map((v) => v[0]) ?? [];
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(
      (Math.max(...xs) - Math.min(...xs)) * 1.5,
    );
  }, 30000);

  test('threshold above the field peak yields no surface', () => {
    expect(evaluateMetaballMesh({ ...defaultMetaball(), threshold: 1.5 })).toBeNull();
  }, 30000);
});

describe('metaball family sharing', () => {
  const object = (id: string, name: string, x: number): BlenderObject => ({
    id,
    name,
    kind: 'metaball',
    metaball: { ...defaultMetaball(), resolution: 0.08 },
    transform: { ...identityTransform(), position: [x, 0, 0] },
    color: '#8a8f98',
    visible: true,
  });

  test('same-prefix objects share one surface owned by the basis', () => {
    const basis = object('a', 'Mball', 0);
    const member = object('b', 'Mball.001', 0.7);
    const other = object('c', 'Other', 5);
    const document: BlenderSceneDocument = {
      schemaVersion: 1,
      assets: {},
      objects: [member, basis, other],
    };
    const family = metaballFamily(document, member);
    expect(family?.basis.id).toBe('a');
    expect(family?.elements).toHaveLength(2);
    expect(family?.elements[1]?.co[0]).toBeCloseTo(0.7);
    expect(evaluateMetaballFamilyMesh(document, member)).toBeNull();
    const mesh = evaluateMetaballFamilyMesh(document, basis);
    expect(mesh).not.toBeNull();
    expect(manifold(mesh as never)).toBe(true);
    const maxX = Math.max(...(mesh?.vertices.map((v) => v[0]) ?? []));
    expect(maxX).toBeGreaterThan(0.9); // reaches into the member ball
  }, 30000);
});

describe('metaball operators', () => {
  test('add, duplicate, retype, move and delete elements', () => {
    let metaball = defaultMetaball();
    metaball = applyMetaballOperator(metaball, { type: 'addElement', elementType: 'capsule' });
    expect(metaball.elements).toHaveLength(2);
    expect(metaball.elements[1]?.type).toBe('capsule');
    metaball = applyMetaballOperator(metaball, { type: 'duplicateElement', elementIndex: 0 });
    expect(metaball.elements).toHaveLength(3);
    metaball = applyMetaballOperator(metaball, {
      type: 'setElementType',
      elementIndex: 2,
      elementType: 'cube',
    });
    expect(metaball.elements[2]?.type).toBe('cube');
    metaball = applyMetaballOperator(metaball, {
      type: 'moveElement',
      elementIndex: 2,
      co: [1, 2, 3],
    });
    expect(metaball.elements[2]?.co).toEqual([1, 2, 3]);
    metaball = applyMetaballOperator(metaball, { type: 'deleteElement', elementIndex: 2 });
    expect(metaball.elements).toHaveLength(2);
    expect(() =>
      applyMetaballOperator(defaultMetaball(), { type: 'deleteElement', elementIndex: 0 }),
    ).toThrow();
    expect(() =>
      applyMetaballOperator(metaball, { type: 'deleteElement', elementIndex: 9 }),
    ).toThrow();
  }, 30000);
});
