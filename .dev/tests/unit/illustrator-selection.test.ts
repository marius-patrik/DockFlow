import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
=======
import { lassoSelect } from '@dockflow/plugin-cad/functions/lasso-select';
>>>>>>> origin/agent/fix-final-devtools
import { applySavedSelection } from '@dockflow/plugin-vector/functions/illustrator/apply-saved-selection';
import { applyTransformSpec } from '@dockflow/plugin-vector/functions/illustrator/apply-transform-spec';
import { boundingBoxHandles } from '@dockflow/plugin-vector/functions/illustrator/bounding-box-handles';
import { boundingBoxTransform } from '@dockflow/plugin-vector/functions/illustrator/bounding-box-transform';
import { copyNodes } from '@dockflow/plugin-vector/functions/illustrator/copy-nodes';
import { createHistory } from '@dockflow/plugin-vector/functions/illustrator/create-history';
import { cutNodes } from '@dockflow/plugin-vector/functions/illustrator/cut-nodes';
import { deleteAnchors } from '@dockflow/plugin-vector/functions/illustrator/delete-anchors';
import { deleteSavedSelection } from '@dockflow/plugin-vector/functions/illustrator/delete-saved-selection';
import { deleteSegment } from '@dockflow/plugin-vector/functions/illustrator/delete-segment';
import { distanceAngleFromMove } from '@dockflow/plugin-vector/functions/illustrator/distance-angle-from-move';
import { findByName } from '@dockflow/plugin-vector/functions/illustrator/find-by-name';
import { groupSelectionAscend } from '@dockflow/plugin-vector/functions/illustrator/group-selection-ascend';
import { hideSelected } from '@dockflow/plugin-vector/functions/illustrator/hide-selected';
import { historyPush } from '@dockflow/plugin-vector/functions/illustrator/history-push';
import { historyRedo } from '@dockflow/plugin-vector/functions/illustrator/history-redo';
import { historyUndo } from '@dockflow/plugin-vector/functions/illustrator/history-undo';
import { identityTransform } from '@dockflow/plugin-vector/functions/illustrator/identity-transform';
<<<<<<< HEAD
import { lassoSelect } from '@dockflow/plugin-vector/functions/illustrator/lasso-select';
=======
>>>>>>> origin/agent/fix-final-devtools
import { lockSelected } from '@dockflow/plugin-vector/functions/illustrator/lock-selected';
import { magicWand } from '@dockflow/plugin-vector/functions/illustrator/magic-wand';
import { marqueeSelect } from '@dockflow/plugin-vector/functions/illustrator/marquee-select';
import {
  createDocument,
  defaultAppearance,
  fillItem,
  normalizeDocument,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveAnchors } from '@dockflow/plugin-vector/functions/illustrator/move-anchors';
import { moveFromDistanceAngle } from '@dockflow/plugin-vector/functions/illustrator/move-from-distance-angle';
import { pasteClipboard } from '@dockflow/plugin-vector/functions/illustrator/paste-clipboard';
import { reselect } from '@dockflow/plugin-vector/functions/illustrator/reselect';
import { saveSelection } from '@dockflow/plugin-vector/functions/illustrator/save-selection';
import { selectAll } from '@dockflow/plugin-vector/functions/illustrator/select-all';
import { selectInverse } from '@dockflow/plugin-vector/functions/illustrator/select-inverse';
import { selectObject } from '@dockflow/plugin-vector/functions/illustrator/select-object';
import { selectOnActiveArtboard } from '@dockflow/plugin-vector/functions/illustrator/select-on-active-artboard';
import { selectSame } from '@dockflow/plugin-vector/functions/illustrator/select-same';
import { selectionHighlights } from '@dockflow/plugin-vector/functions/illustrator/selection-highlights';
import { hitTest } from '@dockflow/plugin-vector/functions/illustrator/selection-transform-hit-test';
import { setSelectionTransform } from '@dockflow/plugin-vector/functions/illustrator/set-selection-transform';
import { showAll } from '@dockflow/plugin-vector/functions/illustrator/show-all';
import { smartSnap } from '@dockflow/plugin-vector/functions/illustrator/smart-snap';
import { unlockAll } from '@dockflow/plugin-vector/functions/illustrator/unlock-all';
<<<<<<< HEAD
import { zoomToSelection } from '@dockflow/plugin-vector/functions/illustrator/zoom-to-selection';
=======
import { zoomToSelection } from '../../../packages/server/src/zoom-to-selection';
>>>>>>> origin/agent/fix-final-devtools

const rect = (id: string, x: number, y: number, fill = '#e03131'): VectorNode => ({
  kind: 'shape',
  id,
  name: id,
  shape: 'rect',
  x,
  y,
  width: 100,
  height: 80,
  appearance: {
    items: [strokeItem(solidPaint('#1c1c1e')), fillItem(solidPaint(fill))],
    opacity: 1,
  },
  visible: true,
  locked: false,
  layerId: 'layer-1',
});
const path = (id: string, anchors: { x: number; y: number }[], closed = false): VectorNode => ({
  kind: 'path',
  id,
  name: id,
  subpaths: [
    {
      closed,
      anchors: anchors.map((point, i) => ({
        point,
        ...(i === 1 ? { outHandle: { x: point.x + 20, y: point.y } } : {}),
      })),
    },
  ],
  appearance: defaultAppearance(),
  visible: true,
  locked: false,
  layerId: 'layer-1',
});
function fixture(): VectorDocument {
  const doc = createDocument('Selection');
  doc.nodes = [
    rect('red-a', 10, 10),
    rect('red-b', 200, 10, '#e8590c'),
    rect('blue', 400, 10, '#1971c2'),
    { ...rect('locked', 10, 200), locked: true },
    { ...rect('hidden', 200, 200), visible: false },
    rect('offboard', 2000, 2000),
    {
      kind: 'group',
      id: 'outer',
      name: 'outer',
      children: [
        {
          kind: 'group',
          id: 'inner',
          name: 'inner',
          children: [rect('nested', 50, 350)],
          appearance: defaultAppearance(),
          visible: true,
          locked: false,
          layerId: 'layer-1',
        },
      ],
      appearance: defaultAppearance(),
      visible: true,
      locked: false,
      layerId: 'layer-1',
    },
    {
      kind: 'text',
      id: 'point-text',
      name: 'point-text',
      text: 'Hello',
      x: 10,
      y: 500,
      fontSize: 24,
      appearance: defaultAppearance(),
      visible: true,
      locked: false,
      layerId: 'layer-1',
    },
    path('curve', [
      { x: 300, y: 300 },
      { x: 400, y: 300 },
      { x: 500, y: 300 },
    ]),
    path('stray', [{ x: 600, y: 300 }]),
  ];
  return doc;
}

describe('select menu + same/object', () => {
  test('all / artboard / inverse / reselect honour lock+hide', () => {
    const doc = fixture();
    expect(selectAll(doc).filter((id) => id === 'locked' || id === 'hidden')).toEqual([]);
    expect(selectOnActiveArtboard(doc)).toContain('red-a');
    expect(selectOnActiveArtboard(doc).filter((id) => id === 'offboard')).toEqual([]);
    expect(selectInverse(doc, ['red-a']).filter((id) => id === 'red-a')).toEqual([]);
    expect(reselect(doc, ['red-a', 'locked', 'gone'])).toEqual(['red-a']);
  });
  test('same fill colour / shape / stroke weight', () => {
    const doc = fixture();
    expect(selectSame(doc, 'red-a', 'fill-colour')).toEqual(['red-a', 'offboard']);
    expect(selectSame(doc, 'red-a', 'shape')).toContain('blue');
    expect(selectSame(doc, 'red-a', 'stroke-weight')).toContain('offboard');
    expect(selectSame(doc, 'red-a', 'blending-mode')).toContain('blue');
  });
  test('object criteria', () => {
    const doc = fixture();
    expect(selectObject(doc, 'all-text').nodeIds).toEqual(['point-text']);
    expect(selectObject(doc, 'point-text').nodeIds).toEqual(['point-text']);
    expect(selectObject(doc, 'area-text').nodeIds).toEqual([]);
    expect(selectObject(doc, 'stray-points').nodeIds).toEqual(['stray']);
    const handles = selectObject(doc, 'direction-handles');
    expect(handles.nodeIds).toEqual(['curve']);
    expect(handles.anchors).toEqual([{ nodeId: 'curve', subpath: 0, anchor: 1 }]);
  });
  test('magic wand tolerance', () => {
    const doc = fixture();
    const near = magicWand(doc, 'red-a', {
      fillColour: true,
      strokeColour: false,
      strokeWeight: false,
      opacity: false,
      blendingMode: false,
      tolerance: 80,
    });
    expect(near).toContain('red-b');
    expect(near.filter((id) => id === 'blue')).toEqual([]);
  });
});

describe('marquee / lasso / group ascent', () => {
  test('marquee objects + anchors, lasso anchors', () => {
    const doc = fixture();
    expect(marqueeSelect(doc, { x: 0, y: 0, width: 150, height: 150 }).nodeIds).toEqual(['red-a']);
    const anchors = marqueeSelect(doc, { x: 290, y: 290, width: 120, height: 30 }, 'anchors');
    expect(anchors.anchors).toHaveLength(2);
    const lasso = lassoSelect(
      doc,
      [
        { x: 290, y: 290 },
        { x: 520, y: 290 },
        { x: 520, y: 320 },
        { x: 290, y: 320 },
      ],
      'anchors',
    );
    expect(lasso.anchors).toHaveLength(3);
  });
  test('group selection ascends nesting', () => {
    const doc = fixture();
    expect(groupSelectionAscend(doc, 'nested', null)).toBe('inner');
    expect(groupSelectionAscend(doc, 'nested', 'inner')).toBe('outer');
    expect(groupSelectionAscend(doc, 'nested', 'outer')).toBe('outer');
  });
});

describe('saved selections, lock/hide, delete semantics', () => {
  test('save/apply/delete round-trip + normalize migration', () => {
    let doc = saveSelection(fixture(), 'Reds', ['red-a', 'locked']);
    expect(applySavedSelection(doc, doc.savedSelections[0]!.id)).toEqual(['red-a']);
    doc = deleteSavedSelection(doc, doc.savedSelections[0]!.id);
    expect(doc.savedSelections).toEqual([]);
    const migrated = normalizeDocument({ name: 'old', nodes: [] });
    expect(migrated.savedSelections).toEqual([]);
    expect(migrated.viewPrefs.selectionTolerance).toBe(3);
  });
  test('lock/hide + unlock/show all', () => {
    let doc = lockSelected(fixture(), ['red-a']);
    expect(selectAll(doc).filter((id) => id === 'red-a')).toEqual([]);
    doc = hideSelected(doc, ['blue']);
    expect(selectAll(doc).filter((id) => id === 'red-a' || id === 'blue')).toEqual([]);
    doc = showAll(unlockAll(doc));
    expect(selectAll(doc)).toContain('red-a');
    expect(selectAll(doc)).toContain('locked');
  });
  test('delete anchor splits open path; delete segment opens closed', () => {
    const doc = fixture();
    const after = deleteAnchors(doc, [{ nodeId: 'curve', subpath: 0, anchor: 1 }]);
    const curve = after.nodes.find((n) => n.id === 'curve');
    expect(curve?.kind === 'path' && curve.subpaths).toEqual([]);
    const moved = moveAnchors(doc, [{ nodeId: 'curve', subpath: 0, anchor: 0 }], 5, -5);
    const movedCurve = moved.nodes.find((n) => n.id === 'curve');
    expect(movedCurve?.kind === 'path' && movedCurve.subpaths[0]!.anchors[0]!.point).toEqual({
      x: 305,
      y: 295,
    });
    const tri = fixture();
    tri.nodes = [
      path(
        'tri',
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 10, y: 10 },
        ],
        true,
      ),
    ];
    const opened = deleteSegment(tri, 'tri', 0, 0);
    const triNode = opened.nodes[0]!;
    expect(triNode.kind === 'path' && triNode.subpaths[0]!.closed).toBe(false);
    expect(triNode.kind === 'path' && triNode.subpaths[0]!.anchors[0]!.point).toEqual({
      x: 10,
      y: 0,
    });
  });
});

describe('clipboard variants', () => {
  test('paste front/back/in-place/offset + cut', () => {
    const doc = fixture();
    const payload = copyNodes(doc, ['red-a']);
    const front = pasteClipboard(doc, payload, 'front');
    expect(front.document.nodes[front.document.nodes.length - 1]!.id).toBe(front.nodeIds[0]!);
    const back = pasteClipboard(doc, payload, 'back');
    expect(back.document.nodes[0]!.id).toBe(back.nodeIds[0]!);
    const inPlace = pasteClipboard(doc, payload, 'in-place');
    const copy = inPlace.document.nodes.find((n) => n.id === inPlace.nodeIds[0]);
    expect(copy?.kind === 'shape' && copy.x).toBe(10);
    const offset = pasteClipboard(doc, payload, 'offset');
    const centred = offset.document.nodes.find((n) => n.id === offset.nodeIds[0]);
    expect(centred?.kind === 'shape' && centred.x).toBe(350);
    const cut = cutNodes(doc, ['red-a']);
    expect(cut.document.nodes.some((n) => n.id === 'red-a')).toBe(false);
    expect(cut.clipboard.nodes).toHaveLength(1);
  });
});

describe('transforms', () => {
  test('move dialog maths + transform again with copy', () => {
    expect(moveFromDistanceAngle(100, 0)).toEqual({ x: 100, y: 0 });
    expect(distanceAngleFromMove(0, 50)).toEqual({ distance: 50, angle: 90 });
    const doc = fixture();
    const spec = { ...identityTransform(), dx: 40, dy: 0, copy: true };
    const once = applyTransformSpec(doc, ['red-a'], spec);
    const twice = applyTransformSpec(once.document, once.nodeIds, spec);
    const xs = twice.document.nodes
      .filter((n) => n.kind === 'shape' && n.name === 'red-a')
      .map((n) => (n.kind === 'shape' ? n.x : 0))
      .sort((a, b) => a - b);
    expect(xs).toEqual([10, 50, 90]);
  });
  test('bounding box resize/flip/rotate/shear + handles', () => {
    const bounds = { x: 0, y: 0, width: 100, height: 80 };
    expect(boundingBoxHandles(bounds)).toHaveLength(8);
    const grown = boundingBoxTransform(bounds, 'se', { x: 200, y: 160 });
    expect(grown.scaleX).toBe(2);
    expect(grown.scaleY).toBe(2);
    const flipped = boundingBoxTransform(bounds, 'e', { x: -50, y: 40 });
    expect(flipped.scaleX).toBeLessThan(0);
    const rotated = boundingBoxTransform(
      bounds,
      'rotate',
      { x: 50, y: 140 },
      {
        startPoint: { x: 150, y: 40 },
      },
    );
    expect(rotated.rotation).toBeCloseTo(90, 5);
    const sheared = boundingBoxTransform(bounds, 'n', { x: 90, y: 0 }, { ctrl: true });
    expect(sheared.shear).toBeGreaterThan(0);
  });
  test('transform panel numeric with reference point', () => {
    const doc = fixture();
    const { document } = setSelectionTransform(doc, ['red-a'], { x: 110, width: 200 }, 0);
    const node = document.nodes.find((n) => n.id === 'red-a');
    expect(node?.kind === 'shape' && node.x).toBeCloseTo(110, 5);
    expect(node?.kind === 'shape' && node.width).toBeCloseTo(200, 5);
  });
  test('scale strokes preference', () => {
    const doc = fixture();
    doc.viewPrefs.scaleStrokesAndEffects = true;
    const { document } = applyTransformSpec(doc, ['red-a'], {
      ...identityTransform(),
      scaleX: 2,
      scaleY: 2,
    });
    const node = document.nodes.find((n) => n.id === 'red-a');
    const weight = node?.appearance.items.find((i) => i.kind === 'stroke')?.stroke?.weight;
    expect(weight).toBeCloseTo(3, 5);
  });
});

describe('hit test, snap, highlights, find, history', () => {
  test('path-only preference + tolerance', () => {
    const doc = fixture();
    expect(hitTest(doc, { x: 60, y: 50 })?.id).toBe('red-a');
    expect(hitTest(doc, { x: 60, y: 50 }, { pathOnly: true })).toBeNull();
    expect(hitTest(doc, { x: 11, y: 50 }, { pathOnly: true, tolerance: 3 })?.id).toBe('red-a');
  });
  test('smart snap anchor/centre, highlights, find, zoom', () => {
    const doc = fixture();
    expect(smartSnap(doc, { x: 12, y: 12 }, 6)?.kind).toBe('anchor');
    expect(smartSnap(doc, { x: 61, y: 51 }, 6)?.kind).toBe('centre');
    const highlights = selectionHighlights(
      doc,
      ['curve'],
      [{ nodeId: 'curve', subpath: 0, anchor: 1 }],
    );
    expect(highlights[0]!.anchors.map((a) => a.selected)).toEqual([false, true, false]);
    expect(highlights[0]!.segments).toHaveLength(2);
    expect(findByName(doc, 'red').nodeIds).toEqual(['red-a', 'red-b']);
    const view = zoomToSelection(doc, ['red-a'], { width: 900, height: 600 });
    expect(view && view.scale).toBeGreaterThan(1);
  });
  test('named history undo/redo + invalidation', () => {
    const doc = fixture();
    let history = createHistory(2);
    history = historyPush(history, 'Move', doc);
    const changed = lockSelected(doc, ['red-a']);
    const undone = historyUndo(history, changed);
    expect(undone?.label).toBe('Move');
    const redone = undone && historyRedo(undone.history, undone.document);
    expect(redone?.label).toBe('Move');
    const invalidated = redone && historyPush(redone.history, 'Delete', doc);
    expect(invalidated?.future).toEqual([]);
  });
});
