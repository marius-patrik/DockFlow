import { describe, expect, test } from 'bun:test';
import { applyClickSelection } from '@dockflow/plugin-cad/functions/apply-click-selection';
import { applyNamedViewOp } from '@dockflow/plugin-cad/functions/apply-named-view-op';
import { applySelectionSetOp } from '@dockflow/plugin-cad/functions/apply-selection-set-op';
import { applyVisibilityOp } from '@dockflow/plugin-cad/functions/apply-visibility-op';
import { boxSelect } from '@dockflow/plugin-cad/functions/box-select';
import { cycleColour } from '@dockflow/plugin-cad/functions/cycle-colour';
import { cycleHit } from '@dockflow/plugin-cad/functions/cycle-hit';
import { defaultCadViewport } from '@dockflow/plugin-cad/functions/default-cad-viewport';
import { filterTreeNames } from '@dockflow/plugin-cad/functions/filter-tree-names';
import { fitPose } from '@dockflow/plugin-cad/functions/fit-pose';
import { focalToFov } from '@dockflow/plugin-cad/functions/focal-to-fov';
import { gridSpacingForDistance } from '@dockflow/plugin-cad/functions/grid-spacing-for-distance';
import { inspectMesh } from '@dockflow/plugin-cad/functions/inspect-mesh';
import { interferenceVolume } from '@dockflow/plugin-cad/functions/interference-volume';
import { lookAtPose } from '@dockflow/plugin-cad/functions/look-at-pose';
import { measureAngle } from '@dockflow/plugin-cad/functions/measure-angle';
import { measureDistance } from '@dockflow/plugin-cad/functions/measure-distance';
import { meshBounds } from '@dockflow/plugin-cad/functions/mesh-bounds';
import { minDistanceBetween } from '@dockflow/plugin-cad/functions/min-distance-between';
import { normalizeCadViewport } from '@dockflow/plugin-cad/functions/normalize-cad-viewport';
import { sectionAnalysis } from '@dockflow/plugin-cad/functions/section-analysis';
import { standardViewPose } from '@dockflow/plugin-cad/functions/standard-view-pose';
import { viewCubePose } from '@dockflow/plugin-cad/functions/view-cube-pose';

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
