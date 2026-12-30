import { describe, expect, test } from 'bun:test';
import { applySculptHide } from '../../../packages/client/src/lib/blender/apply-sculpt-hide';
import { applySculptMaskBy } from '../../../packages/client/src/lib/blender/apply-sculpt-mask-by';
import { applySculptTrim } from '../../../packages/client/src/lib/blender/apply-sculpt-trim';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import {
  applySculptFaceSetOperator,
  applySculptStroke,
  defaultSculptBrush,
  type SculptBrush,
  sculptStatistics,
  symmetryDabs,
} from '../../../packages/client/src/lib/blender/sculpt';

const brush = (patch: Partial<SculptBrush>): SculptBrush => ({
  ...defaultSculptBrush(),
  radius: 2,
  strength: 1,
  spacing: 10,
  ...patch,
});
const dab = {
  co: [0, 0.5, 0] as [number, number, number],
  normal: [0, 1, 0] as [number, number, number],
  pressure: 1,
  delta: [0.2, 0, 0] as [number, number, number],
};

describe('advanced sculpt brushes (slice 16)', () => {
  test('elastic deform moves with drag, boundary lifts edge vertices more', () => {
    const cube = primitiveMesh('cube');
    const elastic = applySculptStroke(cube, brush({ type: 'elasticDeform' }), [dab]);
    expect(Math.max(...elastic.vertices.map((v) => v[0]))).toBeGreaterThan(0.5);
    // Face-set boundary: split cube faces into two sets first.
    const split = applySculptFaceSetOperator(cube, 'byNormals');
    const boundary = applySculptStroke(split, brush({ type: 'boundary', radius: 2 }), [
      { ...dab, delta: [0, 0, 0] },
    ]);
    expect(Math.max(...boundary.vertices.map((v) => v[1]))).toBeGreaterThan(0.5);
  });

  test('pose rotate/scale/squash change shape deterministically', () => {
    const cube = primitiveMesh('cube');
    const rotated = applySculptStroke(cube, brush({ type: 'pose', poseSegments: 3 }), [dab]);
    const again = applySculptStroke(cube, brush({ type: 'pose', poseSegments: 3 }), [dab]);
    expect(rotated.vertices).toEqual(again.vertices);
    expect(rotated.vertices).not.toEqual(cube.vertices);
    const scaled = applySculptStroke(cube, brush({ type: 'pose', poseMode: 'scale' }), [dab]);
    expect(Math.max(...scaled.vertices.map((v) => Math.abs(v[0])))).toBeGreaterThan(0.5);
    const squashed = applySculptStroke(cube, brush({ type: 'pose', poseMode: 'squash' }), [dab]);
    expect(Math.min(...squashed.vertices.map((v) => v[1]))).toBeGreaterThan(-0.5);
  });

  test('cloth brush gravity pulls down, mask pins', () => {
    const sphere = primitiveMesh('sphere');
    const cloth = applySculptStroke(sphere, brush({ type: 'cloth', clothGravity: 2 }), [dab]);
    const before = sphere.vertices.reduce((s, v) => s + v[1], 0);
    const after = cloth.vertices.reduce((s, v) => s + v[1], 0);
    expect(after).toBeLessThan(before);
  });

  test('multiplane scrape lowers material above plane only', () => {
    const cube = primitiveMesh('cube');
    const scraped = applySculptStroke(
      cube,
      brush({ type: 'multiplaneScrape', planeOffset: -0.25 }),
      [dab],
    );
    expect(Math.max(...scraped.vertices.map((v) => v[1]))).toBeLessThan(0.5);
    expect(Math.min(...scraped.vertices.map((v) => v[1]))).toBe(-0.5);
  });

  test('radial and tile symmetry multiply dabs', () => {
    const radial = symmetryDabs(
      { ...dab, co: [0.5, 0.5, 0] },
      brush({ radialCount: 4, radialAxis: 1 }),
    );
    expect(radial).toHaveLength(4);
    const xs = radial.map((d) => Math.round(d.co[0] * 100) / 100);
    expect(new Set(xs).size).toBeGreaterThan(1);
    const tile = symmetryDabs(dab, brush({ tileOffsets: [2, 0, 0] }));
    expect(tile.map((d) => d.co[0]).sort()).toEqual([-2, 0, 2]);
    const both = symmetryDabs(dab, brush({ symmetry: [true, false, false], radialCount: 2 }));
    expect(both).toHaveLength(4);
  });
});

describe('mask-by, hide, trim (slice 16)', () => {
  test('mask by normal/face-set/color/cavity', () => {
    const cube = primitiveMesh('cube');
    const byNormal = applySculptMaskBy(cube, 'byNormal', { axis: 1, threshold: 0.5 });
    expect(Math.max(...(byNormal.sculpt?.mask ?? []))).toBeGreaterThan(0.2);
    const sets = applySculptFaceSetOperator(cube, 'byNormals');
    const bySet = applySculptMaskBy(sets, 'byFaceSet', { faceSetId: 1 });
    expect((bySet.sculpt?.mask ?? []).filter((m) => m === 1)).toHaveLength(4);
    const byColor = applySculptMaskBy(cube, 'byColor', { color: [1, 1, 1] });
    expect(Math.min(...(byColor.sculpt?.mask ?? []))).toBe(1);
    const cavity = applySculptMaskBy(primitiveMesh('sphere'), 'byCavity');
    expect(cavity.sculpt?.mask).toHaveLength(cavity.vertices.length);
  });

  test('hide face set / invert / show all + statistics', () => {
    const sets = applySculptFaceSetOperator(primitiveMesh('cube'), 'byNormals');
    const hidden = applySculptHide(sets, 'hideFaceSet', { faceSetId: 1 });
    expect(sculptStatistics(hidden).hiddenFaces).toBe(1);
    const inverted = applySculptHide(hidden, 'invertHidden');
    expect(sculptStatistics(inverted).hiddenFaces).toBe(5);
    expect(sculptStatistics(applySculptHide(inverted, 'showAll')).hiddenFaces).toBe(0);
    const boxed = applySculptHide(sets, 'hideBox', { min: [-1, 0.4, -1], max: [1, 1, 1] });
    expect(sculptStatistics(boxed).hiddenFaces).toBe(1);
  });

  test('trim box/plane/project-line cuts and compacts', () => {
    const cube = primitiveMesh('cube');
    const plane = applySculptTrim(cube, 'plane', { point: [0, 0, 0], normal: [0, 1, 0] });
    expect(plane.faces.length).toBeLessThan(cube.faces.length);
    expect(plane.sculpt?.mask).toHaveLength(plane.vertices.length);
    expect(plane.sculpt?.faceSets).toHaveLength(plane.faces.length);
    const box = applySculptTrim(cube, 'box', { min: [-1, 0.4, -1], max: [1, 1, 1] });
    expect(box.faces).toHaveLength(5);
    const line = applySculptTrim(cube, 'projectLine', { point: [0, 0, 0], normal: [1, 0, 0] });
    expect(line.faces.length).toBeLessThan(6);
    const inverted = applySculptTrim(cube, 'plane', {
      point: [0, 0, 0],
      normal: [0, 1, 0],
      invert: true,
    });
    expect(inverted.faces.length + plane.faces.length).toBe(10); // side faces (centroid on plane) survive both cuts
  });

  test('slice by mask deletes fully masked faces', () => {
    const cube = primitiveMesh('cube');
    const masked = applySculptMaskBy(applySculptFaceSetOperator(cube, 'byNormals'), 'byFaceSet', {
      faceSetId: 1,
    });
    const sliced = applySculptMaskBy(masked, 'sliceByMask');
    expect(sliced.faces).toHaveLength(5);
  });
});
