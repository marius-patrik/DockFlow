import { describe, expect, test } from 'bun:test';
import { applyClickSelection } from '../../../packages/client/src/lib/cad/apply-click-selection';
import { applyNamedViewOp } from '../../../packages/client/src/lib/cad/apply-named-view-op';
import { applySelectionSetOp } from '../../../packages/client/src/lib/cad/apply-selection-set-op';
import { applyVisibilityOp } from '../../../packages/client/src/lib/cad/apply-visibility-op';
import { boxSelect } from '../../../packages/client/src/lib/cad/box-select';
import { cycleColour } from '../../../packages/client/src/lib/cad/cycle-colour';
import { cycleHit } from '../../../packages/client/src/lib/cad/cycle-hit';
import { defaultCadViewport } from '../../../packages/client/src/lib/cad/default-cad-viewport';
import { filterTreeNames } from '../../../packages/client/src/lib/cad/filter-tree-names';
import { fitPose } from '../../../packages/client/src/lib/cad/fit-pose';
import { focalToFov } from '../../../packages/client/src/lib/cad/focal-to-fov';
import { gridSpacingForDistance } from '../../../packages/client/src/lib/cad/grid-spacing-for-distance';
import { inspectMesh } from '../../../packages/client/src/lib/cad/inspect-mesh';
import { interferenceVolume } from '../../../packages/client/src/lib/cad/interference-volume';
import { lookAtPose } from '../../../packages/client/src/lib/cad/look-at-pose';
import { measureAngle } from '../../../packages/client/src/lib/cad/measure-angle';
import { measureDistance } from '../../../packages/client/src/lib/cad/measure-distance';
import { meshBounds } from '../../../packages/client/src/lib/cad/mesh-bounds';
import { minDistanceBetween } from '../../../packages/client/src/lib/cad/min-distance-between';
import { normalizeCadViewport } from '../../../packages/client/src/lib/cad/normalize-cad-viewport';
import { sectionAnalysis } from '../../../packages/client/src/lib/cad/section-analysis';
import { standardViewPose } from '../../../packages/client/src/lib/cad/standard-view-pose';
import { viewCubePose } from '../../../packages/client/src/lib/cad/view-cube-pose';

// Unit cube mesh (0..10 mm), outward winding.
const CUBE_POSITIONS = [
  0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10,
];
const CUBE_INDICES = [
  0,
  2,
  1,
  0,
  3,
  2, // bottom
  4,
  5,
  6,
  4,
  6,
  7, // top
  0,
  1,
  5,
  0,
  5,
  4, // front
  2,
  3,
  7,
  2,
  7,
  6, // back
  0,
  4,
  7,
  0,
  7,
  3, // left
  1,
  2,
  6,
  1,
  6,
  5, // right
];

describe('cad viewport camera', () => {
  test('standard views + home + viewcube + look-at', () => {
    const state = defaultCadViewport();
    expect(standardViewPose('front', state.pose).direction).toEqual([0, -1, 0]);
    expect(standardViewPose('top', state.pose).up).toEqual([0, 1, 0]);
    const iso = standardViewPose('isometric', state.pose);
    expect(Math.hypot(...iso.direction)).toBeCloseTo(1);
    expect(standardViewPose('home', state.pose, state.homePose).direction).toEqual(
      state.homePose.direction,
    );
    const corner = viewCubePose([1, -1, 1], state.pose);
    expect(corner.direction[0]).toBeCloseTo(0.577, 2);
    expect(lookAtPose([0, 0, 5], state.pose).direction).toEqual([0, 0, 1]);
  });

  test('fit, focal, grid spacing', () => {
    const bounds = meshBounds(CUBE_POSITIONS);
    expect(bounds?.centre).toEqual([5, 5, 5]);
    const fitted = fitPose(bounds!, defaultCadViewport().pose);
    expect(fitted.target).toEqual([5, 5, 5]);
    expect(fitted.distance).toBeGreaterThan(10);
    expect(focalToFov(50)).toBeCloseTo(27, 0);
    expect(gridSpacingForDistance(180)).toBe(10);
    expect(gridSpacingForDistance(18)).toBe(1);
  });

  test('named views save/recall/update/delete/set-home', () => {
    let state = defaultCadViewport();
    state = applyNamedViewOp(state, { op: 'save', id: 'v1', name: 'Front-ish' }).state;
    expect(state.namedViews).toHaveLength(1);
    const moved = { ...state, pose: standardViewPose('left', state.pose) };
    const recalled = applyNamedViewOp(moved, { op: 'recall', id: 'v1' });
    expect(recalled.recalled?.direction).toEqual(state.pose.direction);
    state = applyNamedViewOp(moved, { op: 'update', id: 'v1' }).state;
    expect(state.namedViews[0]!.pose.direction).toEqual([-1, 0, 0]);
    state = applyNamedViewOp(state, { op: 'set-home' }).state;
    expect(state.homePose.direction).toEqual([-1, 0, 0]);
    state = applyNamedViewOp(state, { op: 'delete', id: 'v1' }).state;
    expect(state.namedViews).toHaveLength(0);
  });

  test('junk normalisation', () => {
    const state = normalizeCadViewport({
      focalLength: 9999,
      background: 'red',
      displayStyle: 'nope',
      namedViews: [{ id: 'a', name: 'A', pose: { direction: [0, 0, 2] }, workspace: 'x' }],
      hiddenIds: ['a', 'a', 3],
    });
    expect(state.focalLength).toBe(300);
    expect(state.background).toBe('#18181b');
    expect(state.displayStyle).toBe('shaded-edges');
    expect(state.namedViews[0]!.workspace).toBe('design');
    expect(state.namedViews[0]!.pose.direction).toEqual([0, 0, 1]);
    expect(state.hiddenIds).toEqual(['a']);
    expect(normalizeCadViewport(null).cameraMode).toBe('perspective');
  });
});

describe('cad viewport visibility + selection', () => {
  test('hide/show/isolate/invert/show-all', () => {
    let state = defaultCadViewport();
    state = applyVisibilityOp(state, { op: 'hide', ids: ['a'] });
    state = applyVisibilityOp(state, { op: 'isolate', ids: ['b'], allIds: ['a', 'b', 'c'] });
    expect(state.hiddenIds.sort()).toEqual(['a', 'c']);
    state = applyVisibilityOp(state, { op: 'invert', allIds: ['a', 'b', 'c'] });
    expect(state.hiddenIds).toEqual(['b']);
    state = applyVisibilityOp(state, { op: 'show', ids: ['b'] });
    expect(state.hiddenIds).toEqual([]);
  });

  test('click, box window vs crossing, cycle, sets, colours, tree filter', () => {
    expect(applyClickSelection(['a'], 'b', false)).toEqual(['b']);
    expect(applyClickSelection(['a'], 'b', true)).toEqual(['a', 'b']);
    expect(applyClickSelection(['a', 'b'], 'a', true)).toEqual(['b']);
    expect(applyClickSelection(['a'], null, false)).toEqual([]);
    const points = [
      { id: 'in', x: 5, y: 5 },
      { id: 'edge', x: 11, y: 5, radius: 2 },
      { id: 'out', x: 30, y: 5 },
    ];
    const box = { x1: 0, y1: 0, x2: 10, y2: 10 };
    expect(boxSelect(points, box, 'window')).toEqual(['in']);
    expect(boxSelect(points, box, 'crossing')).toEqual(['in', 'edge']);
    expect(cycleHit(['a', 'b'], 'a')).toBe('b');
    expect(cycleHit(['a', 'b'], 'b')).toBe('a');
    let state = defaultCadViewport();
    state = applySelectionSetOp(state, { op: 'save', id: 's1', name: 'Holes', memberIds: ['a'] });
    state = applySelectionSetOp(state, { op: 'add', id: 's1', memberIds: ['b', 'a'] });
    expect(state.selectionSets[0]!.memberIds).toEqual(['a', 'b']);
    state = applySelectionSetOp(state, { op: 'remove', id: 's1', memberIds: ['a'] });
    expect(state.selectionSets[0]!.memberIds).toEqual(['b']);
    expect(cycleColour(0)).not.toBe(cycleColour(1));
    expect(filterTreeNames([{ name: 'Příruba' }, { name: 'Base' }], 'prir')).toHaveLength(1);
  });
});

describe('cad viewport measure + inspect + section', () => {
  test('distance/delta/angle/min-distance', () => {
    const measured = measureDistance([0, 0, 0], [3, 4, 0]);
    expect(measured.distance).toBe(5);
    expect(measured.delta).toEqual([3, 4, 0]);
    expect(measureAngle([1, 0, 0], [0, 0, 0], [0, 1, 0])).toBeCloseTo(90);
    expect(
      minDistanceBetween(
        [[0, 0, 0]],
        [
          [3, 4, 0],
          [1, 0, 0],
        ],
      )?.distance,
    ).toBe(1);
  });

  test('cube inspect: volume, area, COM, thickness, draft', () => {
    const report = inspectMesh(CUBE_POSITIONS, CUBE_INDICES);
    expect(report.volume).toBeCloseTo(1000, 0);
    expect(report.surfaceArea).toBeCloseTo(600, 0);
    expect(report.centreOfMass?.[0]).toBeCloseTo(5, 1);
    expect(report.thicknessEstimate).toBeCloseTo(3.33, 1);
    expect(report.draft.positive).toBeGreaterThan(0);
    expect(report.draft.negative).toBeGreaterThan(0);
  });

  test('section area + interference', () => {
    const section = sectionAnalysis(CUBE_POSITIONS, CUBE_INDICES, 'z', 5);
    expect(section.area).toBeCloseTo(100, 0);
    expect(section.perimeter).toBeCloseTo(40, 0);
    const a = meshBounds(CUBE_POSITIONS)!;
    const b = meshBounds(CUBE_POSITIONS.map((v, i) => (i % 3 === 0 ? v + 5 : v)))!;
    expect(interferenceVolume(a, b)).toBeCloseTo(500, 0);
    const clear = meshBounds(CUBE_POSITIONS.map((v, i) => (i % 3 === 0 ? v + 20 : v)))!;
    expect(interferenceVolume(a, clear)).toBe(0);
  });
});
