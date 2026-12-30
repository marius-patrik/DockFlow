import { describe, expect, test } from 'bun:test';
import { applyBrowserOp } from '../../../packages/client/src/lib/cad/apply-browser-op';
import { applyCloseChoice } from '../../../packages/client/src/lib/cad/apply-close-choice';
import { browserTree } from '../../../packages/client/src/lib/cad/browser-tree';
import { closeDesignDecision } from '../../../packages/client/src/lib/cad/close-design-decision';
import { curvatureComb } from '../../../packages/client/src/lib/cad/curvature-comb';
import { explodedOffsets } from '../../../packages/client/src/lib/cad/exploded-offsets';
import { hoverTooltip } from '../../../packages/client/src/lib/cad/hover-tooltip';
import { lassoSelect } from '../../../packages/client/src/lib/cad/lasso-select';
import { markingMenu } from '../../../packages/client/src/lib/cad/marking-menu';
import { paintSelect } from '../../../packages/client/src/lib/cad/paint-select';
import { searchCadCommands } from '../../../packages/client/src/lib/cad/search-cad-commands';
import { shortcutBarCommands } from '../../../packages/client/src/lib/cad/shortcut-bar-commands';
import { spaceMouseStatus } from '../../../packages/client/src/lib/cad/space-mouse-status';
import { undercutAnalysis } from '../../../packages/client/src/lib/cad/undercut-analysis';
import { vertexCurvature } from '../../../packages/client/src/lib/cad/vertex-curvature';
import { zebraBands } from '../../../packages/client/src/lib/cad/zebra-bands';
import type { CadDesign } from '../../../packages/client/src/lib/cad-types';

const design = (): CadDesign =>
  ({
    version: 1,
    units: 'mm',
    features: [
      { id: 'sk1', kind: 'sketch', name: 'Sketch1', plane: 'XY', entities: [] },
      { id: 'ex1', kind: 'extrude', name: 'Extrude1', sketchId: 'sk1', depth: 10 },
    ],
    components: [
      {
        id: 'c1',
        name: 'Bracket',
        definitionId: 'd1',
        transform: { position: [0, 0, 0], rotation: [0, 0, 0] },
      },
      {
        id: 'c2',
        name: 'Bolt',
        definitionId: 'd2',
        parentId: 'c1',
        transform: { position: [5, 0, 0], rotation: [0, 0, 0] },
      },
    ],
    joints: [
      {
        id: 'j1',
        name: 'Revolute1',
        type: 'revolute',
        parentInstanceId: 'c1',
        childInstanceId: 'c2',
        origin: [0, 0, 0],
        axis: [0, 0, 1],
        offset: { position: [0, 0, 0], rotation: [0, 0, 0] },
        values: [0, 0, 0],
      },
    ],
  }) as unknown as CadDesign;

describe('cad viewport interaction slice 35', () => {
  test('close design prompts only when dirty', () => {
    expect(closeDesignDecision({ dirty: false, autosaveEnabled: true }).prompt).toBe(false);
    const dirty = closeDesignDecision({ dirty: true, autosaveEnabled: false });
    expect(dirty.choices).toEqual(['save', 'discard', 'cancel']);
    expect(dirty.defaultChoice).toBe('cancel');
    expect(applyCloseChoice('save', true)).toEqual({ close: true, saveFirst: true });
    expect(applyCloseChoice('cancel', true).close).toBe(false);
  });

  test('lasso and paint selection modes', () => {
    const entities = [
      { id: 'a', x: 5, y: 5 },
      { id: 'b', x: 50, y: 50 },
      { id: 'c', x: 6, y: 6 },
    ];
    const polygon = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(lassoSelect(entities, polygon)).toEqual(['a', 'c']);
    expect(lassoSelect(entities, polygon, ['b'], 'add')).toEqual(['b', 'a', 'c']);
    expect(lassoSelect(entities, polygon, ['a', 'b'], 'remove')).toEqual(['b']);
    expect(paintSelect(entities, [{ x: 50, y: 50 }], 2)).toEqual(['b']);
    expect(
      paintSelect(
        entities,
        [
          { x: 0, y: 0 },
          { x: 10, y: 10 },
        ],
        1,
        [],
        'replace',
      ),
    ).toEqual(['a', 'c']);
  });

  test('hover tooltip names type and owning feature', () => {
    const tooltip = hoverTooltip({
      id: 'face:3',
      kind: 'face',
      name: 'Face3',
      featureId: 'ex1',
      featureName: 'Extrude1',
    });
    expect(tooltip.lines).toEqual(['face: Face3', 'feature: Extrude1']);
    expect(tooltip.preHighlightId).toBe('face:3');
  });

  test('exploded offsets scale from centroid, manual wins', () => {
    const offsets = explodedOffsets(
      [
        { id: 'a', centre: [0, 0, 0] },
        { id: 'b', centre: [10, 0, 0] },
      ],
      0.5,
      { b: [1, 2, 3] },
    );
    expect(offsets.a).toEqual([-2.5, 0, 0]);
    expect(offsets.b).toEqual([1, 2, 3]);
  });

  test('curvature, zebra, comb and undercut inspect a cube', () => {
    const positions = [
      0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10,
    ];
    const indices = [
      0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 4, 7, 0, 7, 3, 1,
      2, 6, 1, 6, 5,
    ];
    const curvature = vertexCurvature(positions, indices);
    expect(curvature).toHaveLength(8);
    expect(curvature.every((value) => value > 0)).toBe(true);
    expect(zebraBands(positions, indices, [0, 0, 1])).toHaveLength(12);
    const comb = curvatureComb([
      [0, 0, 0],
      [1, 1, 0],
      [2, 0, 0],
    ]);
    expect(comb[1]?.curvature).toBeGreaterThan(0);
    const undercut = undercutAnalysis(positions, indices, [0, 0, 1]);
    expect(undercut.faceCount).toBe(12);
    expect(undercut.undercutFaces.length).toBe(2);
    expect(undercut.accessiblePercent).toBeCloseTo((10 / 12) * 100);
  });

  test('browser tree groups and nests; ops rename/reorder/suppress/isolate', () => {
    const tree = browserTree(design());
    const labels = tree.children.map((node) => node.label);
    expect(labels).toEqual(['Components', 'Bodies', 'Sketches', 'Origins', 'Joints', 'Features']);
    const components = tree.children[0];
    expect(components?.children[0]?.label).toBe('Bracket');
    expect(components?.children[0]?.children[0]?.label).toBe('Bolt');

    const renamed = applyBrowserOp(design(), { op: 'rename', id: 'ex1', name: 'Pad' });
    expect(renamed.design.features[1]?.name).toBe('Pad');
    const reordered = applyBrowserOp(design(), { op: 'reorder', id: 'ex1', direction: 'earlier' });
    expect(reordered.design.features[0]?.id).toBe('ex1');
    const suppressed = applyBrowserOp(design(), { op: 'suppress', id: 'c1', suppressed: true });
    expect(suppressed.design.components?.[0]?.suppressed).toBe(true);
    const isolated = applyBrowserOp(design(), { op: 'isolate', id: 'c1' });
    expect(isolated.hiddenIds.filter((id) => id === 'c1' || id === 'ex1')).toEqual(['ex1']);
  });

  test('marking menu, shortcut bar and command search use the catalogue', () => {
    const menu = markingMenu(design(), 'face');
    expect(menu.length).toBeGreaterThan(0);
    expect(menu[0]?.direction).toBe('north');
    expect(shortcutBarCommands(design()).length).toBeGreaterThan(0);
    const results = searchCadCommands('extrude');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.label.toLowerCase()).toContain('extrude');
    expect(searchCadCommands('')).toEqual([]);
  });

  test('space mouse status is honest', () => {
    expect(spaceMouseStatus(true).supported).toBe(false);
    expect(spaceMouseStatus(false).axes).toHaveLength(6);
  });
});
