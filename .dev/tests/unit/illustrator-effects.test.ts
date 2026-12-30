import { describe, expect, test } from 'bun:test';
import { applyEffectToSelection } from '@dockflow/plugin-vector/functions/illustrator/apply-effect-to-selection';
import { applyGeometryEffect } from '@dockflow/plugin-vector/functions/illustrator/apply-geometry-effect';
import { applyWarpBrush } from '@dockflow/plugin-vector/functions/illustrator/apply-warp-brush';
import { blendIntermediate } from '@dockflow/plugin-vector/functions/illustrator/blend-intermediate';
import { blendStepCount } from '@dockflow/plugin-vector/functions/illustrator/blend-step-count';
import { defaultBlend } from '@dockflow/plugin-vector/functions/illustrator/default-blend';
import { defaultEnvelope } from '@dockflow/plugin-vector/functions/illustrator/default-envelope';
import { defaultRepeat } from '@dockflow/plugin-vector/functions/illustrator/default-repeat';
import { defaultEffect } from '@dockflow/plugin-vector/functions/illustrator/effect-catalog';
import { envelopeMapPoint } from '@dockflow/plugin-vector/functions/illustrator/envelope-map-point';
import {
  evaluateDocument,
  expandAppearance,
} from '@dockflow/plugin-vector/functions/illustrator/evaluate';
import { makeBlend } from '@dockflow/plugin-vector/functions/illustrator/make-blend';
import { makeEnvelope } from '@dockflow/plugin-vector/functions/illustrator/make-envelope';
import { makeRepeat } from '@dockflow/plugin-vector/functions/illustrator/make-repeat';
import {
  createDocument,
  fillItem,
  nodeBounds,
  nodeSubpaths,
  solidPaint,
  type VectorDocument,
  type VectorNode,
  WARP_STYLES,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveEffect } from '@dockflow/plugin-vector/functions/illustrator/move-effect';
import { releaseEnvelope } from '@dockflow/plugin-vector/functions/illustrator/release-envelope';
import { removeEffect } from '@dockflow/plugin-vector/functions/illustrator/remove-effect';
import { repeatTransforms } from '@dockflow/plugin-vector/functions/illustrator/repeat-transforms';
import { reverseBlend } from '@dockflow/plugin-vector/functions/illustrator/reverse-blend';
import { subpathsBounds } from '@dockflow/plugin-vector/functions/illustrator/subpaths-bounds';
import { exportSvg } from '@dockflow/plugin-vector/functions/illustrator/svg';
import { updateEffect } from '@dockflow/plugin-vector/functions/illustrator/update-effect';
import { updateRepeat } from '@dockflow/plugin-vector/functions/illustrator/update-repeat';
import { warpPoint } from '@dockflow/plugin-vector/functions/illustrator/warp-effect';

const rect = (id: string, x: number, y: number, color = '#e03131'): VectorNode => ({
  kind: 'shape',
  id,
  name: id,
  shape: 'rect',
  x,
  y,
  width: 100,
  height: 80,
  appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
  visible: true,
  locked: false,
});
const docWith = (...nodes: VectorNode[]): VectorDocument => {
  const doc = createDocument();
  doc.nodes = nodes;
  return doc;
};

describe('warp mapping', () => {
  test('all 15 styles map the unit square finitely and bend moves the middle', () => {
    for (const style of WARP_STYLES) {
      const mapped = warpPoint(0.5, 0.5, style, 80, 10, -10);
      expect(Number.isFinite(mapped.x)).toBe(true);
      expect(Number.isFinite(mapped.y)).toBe(true);
    }
    expect(warpPoint(0.5, 0, 'arc', 100).y).toBeLessThan(0);
    expect(warpPoint(0, 0.5, 'arc', 100).y).toBeCloseTo(0.5);
    expect(warpPoint(0.5, 0.5, 'bulge', 100).x).toBeCloseTo(0.5);
  });

  test('non-finite warp inputs fall back to centre / no distortion', () => {
    expect(warpPoint(Number.NaN, Number.POSITIVE_INFINITY, 'arc', 100)).toEqual(
      warpPoint(0.5, 0.5, 'arc', 100),
    );
    expect(warpPoint(0.25, 0.75, 'flag', Number.NaN, Number.POSITIVE_INFINITY, Number.NaN)).toEqual(
      { x: 0.25, y: 0.75 },
    );
    const mapped = warpPoint(0.5, 0, 'arc', Number.POSITIVE_INFINITY);
    expect(mapped).toEqual({ x: 0.5, y: 0 });
  });
});

describe('live effects', () => {
  test('warp effect bends evaluated geometry and stays editable', () => {
    const doc = docWith(rect('a', 0, 0));
    const warped = applyEffectToSelection(doc, ['a'], defaultEffect('warp'));
    const bounds = nodeBounds(evaluateDocument(warped)[0]!.node);
    expect(bounds.y).toBeLessThan(0);
    const effectId = warped.nodes[0]!.appearance.effects![0]!.id ?? '';
    const flattened = updateEffect(warped, 'a', effectId, { bend: 0 });
    expect(nodeBounds(evaluateDocument(flattened)[0]!.node).y).toBeCloseTo(0);
    const removed = removeEffect(flattened, 'a', effectId);
    expect(removed.nodes[0]!.appearance.effects).toEqual([]);
  });

  test('effect stack order, visibility and move', () => {
    let doc = docWith(rect('a', 0, 0));
    doc = applyEffectToSelection(doc, ['a'], defaultEffect('twist'));
    doc = applyEffectToSelection(doc, ['a'], defaultEffect('zigzag'));
    const [first, second] = doc.nodes[0]!.appearance.effects ?? [];
    const moved = moveEffect(doc, 'a', second!.id, -1);
    expect(moved.nodes[0]!.appearance.effects![0]!.id).toBe(second!.id);
    const hidden = updateEffect(moved, 'a', first!.id, { visible: false });
    expect(evaluateDocument(hidden).length).toBe(1);
  });

  test('transform effect copies cumulatively', () => {
    const doc = docWith(rect('a', 0, 0));
    const effect = { ...defaultEffect('transform'), copies: 3, moveX: 120 };
    const evaluated = evaluateDocument(applyEffectToSelection(doc, ['a'], effect as never));
    expect(evaluated.length).toBe(4);
    expect(nodeBounds(evaluated[3]!.node).x).toBeCloseTo(360);
  });

  test('drop shadow and outer glow add silhouette layers behind', () => {
    const doc = docWith(rect('a', 0, 0));
    const shadowed = evaluateDocument(
      applyEffectToSelection(doc, ['a'], defaultEffect('drop-shadow')),
    );
    expect(shadowed.length).toBeGreaterThan(1);
    const glowed = evaluateDocument(
      applyEffectToSelection(doc, ['a'], defaultEffect('outer-glow')),
    );
    expect(nodeBounds(glowed[0]!.node).width).toBeGreaterThan(100);
  });

  test('geometry effects: pucker, roughen seeded, zigzag, convert, offset, round', () => {
    const subpaths = nodeSubpaths(rect('a', 0, 0));
    const bounds = subpathsBounds(subpaths);
    const pucker = applyGeometryEffect(
      subpaths,
      { ...defaultEffect('pucker-bloat'), amount: 80 } as never,
      bounds,
    );
    expect(pucker).not.toBeNull();
    const roughA = applyGeometryEffect(subpaths, defaultEffect('roughen'), bounds);
    const roughB = applyGeometryEffect(subpaths, defaultEffect('roughen'), bounds);
    expect(JSON.stringify(roughA)).toBe(JSON.stringify(roughB));
    const zigzag = applyGeometryEffect(subpaths, defaultEffect('zigzag'), bounds);
    expect(zigzag![0]!.anchors.length).toBeGreaterThan(subpaths[0]!.anchors.length);
    const ellipse = applyGeometryEffect(subpaths, defaultEffect('convert-to-shape'), bounds);
    expect(ellipse![0]!.anchors.length).toBe(4);
    const offset = applyGeometryEffect(subpaths, defaultEffect('offset-path'), bounds);
    expect(subpathsBounds(offset ?? []).width).toBeGreaterThan(100);
    const rounded = applyGeometryEffect(subpaths, defaultEffect('round-corners'), bounds);
    expect(rounded![0]!.anchors.length).toBe(8);
    const marks = applyGeometryEffect(subpaths, defaultEffect('crop-marks'), bounds);
    expect(marks?.length).toBe(subpaths.length + 8);
    const scribble = applyGeometryEffect(subpaths, defaultEffect('scribble'), bounds);
    expect((scribble ?? []).length).toBe(15);
  });

  test('puppet warp pins deform toward the moved pin', () => {
    const doc = docWith(rect('a', 0, 0));
    const effect = {
      ...defaultEffect('puppet-warp'),
      pins: [{ from: { x: 0.5, y: 0.5 }, to: { x: 0.9, y: 0.5 } }],
      showMesh: false,
    };
    const evaluated = evaluateDocument(applyEffectToSelection(doc, ['a'], effect as never));
    expect(nodeBounds(evaluated[0]!.node).x + nodeBounds(evaluated[0]!.node).width).toBeGreaterThan(
      105,
    );
  });

  test('expand appearance bakes effects to plain paths', () => {
    const doc = applyEffectToSelection(docWith(rect('a', 0, 0)), ['a'], defaultEffect('warp'));
    const expanded = expandAppearance(doc, ['a']);
    expect(expanded.nodes[0]!.kind).toBe('path');
    expect(expanded.nodes[0]!.appearance.effects).toBeUndefined();
  });
});

describe('envelope', () => {
  test('make with warp evaluates bent, release restores contents', () => {
    const doc = docWith(rect('a', 0, 0));
    const enveloped = makeEnvelope(doc, ['a'], defaultEnvelope('warp'));
    expect(enveloped.nodes[0]!.kind).toBe('group');
    expect(nodeBounds(evaluateDocument(enveloped)[0]!.node).y).toBeLessThan(0);
    const groupId = enveloped.nodes[0]!.id;
    const released = releaseEnvelope(enveloped, [groupId]);
    expect(released.nodes[0]!.id).toBe('a');
  });

  test('mesh envelope maps through control offsets', () => {
    const spec = {
      ...defaultEnvelope('mesh'),
      rows: 1,
      columns: 1,
      meshPoints: [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0.5, y: 0 },
      ],
    };
    const bounds = { x: 0, y: 0, width: 100, height: 80 };
    expect(envelopeMapPoint(spec, bounds, { x: 100, y: 80 }).x).toBeCloseTo(150);
    expect(envelopeMapPoint(spec, bounds, { x: 0, y: 0 }).x).toBeCloseTo(0);
  });

  test('top-object envelope fits contents into the top shape scanlines', () => {
    const doc = docWith(rect('a', 0, 0), rect('top', 200, 0, '#1971c2'));
    const enveloped = makeEnvelope(doc, ['a', 'top'], defaultEnvelope('top-object'));
    const evaluated = evaluateDocument(enveloped);
    expect(evaluated.length).toBe(1);
    expect(nodeBounds(evaluated[0]!.node).x).toBeGreaterThanOrEqual(199);
  });
});

describe('blend', () => {
  test('specified steps interpolate geometry and colour', () => {
    const doc = docWith(rect('a', 0, 0, '#000000'), rect('b', 300, 0, '#ffffff'));
    const blended = makeBlend(doc, ['a', 'b'], { ...defaultBlend(), steps: 3 });
    const evaluated = evaluateDocument(blended);
    expect(evaluated.length).toBe(5);
    const middle = evaluated[2]!.node;
    expect(nodeBounds(middle).x).toBeCloseTo(150, 0);
    const fill = middle.appearance.items.find((item) => item.kind === 'fill');
    expect(fill?.paint).toEqual({ type: 'solid', color: '#808080' });
  });

  test('smooth colour and specified distance step counts', () => {
    const doc = docWith(rect('a', 0, 0, '#000000'), rect('b', 300, 0, '#ffffff'));
    expect(
      blendStepCount(
        { ...defaultBlend(), spacing: 'smooth-color' },
        doc.nodes[0]!,
        doc.nodes[1]!,
        doc,
      ),
    ).toBe(255);
    expect(
      blendStepCount(
        { ...defaultBlend(), spacing: 'specified-distance', distance: 100 },
        doc.nodes[0]!,
        doc.nodes[1]!,
        doc,
      ),
    ).toBe(2);
  });

  test('reverse front to back swaps sources; expand bakes steps', () => {
    const doc = docWith(rect('a', 0, 0), rect('b', 300, 0));
    const blended = makeBlend(doc, ['a', 'b'], defaultBlend());
    const groupId = blended.nodes[0]!.id;
    const reversed = reverseBlend(blended, groupId, 'front-to-back');
    const group = reversed.nodes[0]!;
    expect(group.kind === 'group' && group.children[0]!.id).toBe('b');
    const expanded = expandAppearance(blended, [groupId]);
    const expandedGroup = expanded.nodes[0]!;
    expect(expandedGroup.kind === 'group' && expandedGroup.children.length).toBe(7);
    expect(expandedGroup.kind === 'group' && expandedGroup.blend).toBeUndefined();
  });

  test('blend intermediate resamples unlike shapes', () => {
    const ellipseNode = rect('b', 300, 0);
    if (ellipseNode.kind === 'shape') ellipseNode.shape = 'ellipse';
    const doc = docWith(rect('a', 0, 0), ellipseNode);
    const middle = blendIntermediate(doc, doc.nodes[0]!, doc.nodes[1]!, 0.5);
    expect(middle.kind).toBe('path');
    expect(nodeBounds(middle).x).toBeGreaterThan(100);
  });
});

describe('repeat', () => {
  test('grid, radial and mirror instance counts; source stays live', () => {
    const doc = docWith(rect('a', 0, 0));
    const grid = makeRepeat(doc, ['a'], { ...defaultRepeat('grid'), rows: 2, columns: 3 });
    expect(evaluateDocument(grid).length).toBe(6);
    const radial = makeRepeat(doc, ['a'], { ...defaultRepeat('radial'), count: 8 });
    expect(evaluateDocument(radial).length).toBe(8);
    const mirror = makeRepeat(doc, ['a'], defaultRepeat('mirror'));
    expect(evaluateDocument(mirror).length).toBe(2);
    const groupId = grid.nodes[0]!.id;
    const updated = updateRepeat(grid, groupId, { columns: 4 });
    expect(evaluateDocument(updated).length).toBe(8);
  });

  test('repeat transforms place grid copies by spacing', () => {
    const matrices = repeatTransforms(
      { ...defaultRepeat('grid'), rows: 1, columns: 3, spacingX: 20 },
      { x: 0, y: 0, width: 100, height: 80 },
    );
    expect(matrices.map((m) => m.e)).toEqual([0, 120, 240]);
  });
});

describe('warp brush family', () => {
  test('warp, twirl, pucker, bloat, scallop, crystallize, wrinkle, reshape deform', () => {
    const subpaths = nodeSubpaths(rect('a', 0, 0));
    const centre = { x: 50, y: 40 };
    for (const tool of [
      'warp',
      'twirl',
      'pucker',
      'bloat',
      'scallop',
      'crystallize',
      'wrinkle',
      'reshape',
    ] as const) {
      const deformed = applyWarpBrush(subpaths, centre, 80, tool, 0.8, { x: 30, y: 0 });
      expect(JSON.stringify(deformed)).not.toBe(JSON.stringify(subpaths));
    }
    const outside = applyWarpBrush(subpaths, { x: 1000, y: 1000 }, 10, 'warp', 1, { x: 50, y: 0 });
    expect(subpathsBounds(outside).x).toBeCloseTo(0);
  });

  test('non-finite or zero-radius warp brush leaves geometry untouched', () => {
    const subpaths = nodeSubpaths(rect('a', 0, 0));
    const centre = { x: 50, y: 40 };
    expect(applyWarpBrush(subpaths, centre, 0, 'warp', 1, { x: 30, y: 0 })).toBe(subpaths);
    expect(
      applyWarpBrush(subpaths, { x: Number.NaN, y: 40 }, 80, 'twirl', 1, { x: 30, y: 0 }),
    ).toBe(subpaths);
    expect(applyWarpBrush(subpaths, centre, 80, 'warp', Number.NaN, { x: 30, y: 0 })).toBe(
      subpaths,
    );
    expect(
      applyWarpBrush(subpaths, centre, Number.POSITIVE_INFINITY, 'bloat', 1, {
        x: Number.POSITIVE_INFINITY,
        y: 0,
      }),
    ).toBe(subpaths);
    const bounds = subpathsBounds(
      applyWarpBrush(subpaths, centre, -5, 'pucker', 1, { x: 30, y: 0 }),
    );
    expect(bounds).toEqual(subpathsBounds(subpaths));
    expect(Number.isFinite(bounds.x + bounds.y + bounds.width + bounds.height)).toBe(true);
  });
});

describe('svg export', () => {
  test('effects and containers export evaluated artwork', () => {
    let doc = docWith(rect('a', 0, 0), rect('b', 300, 0, '#1971c2'));
    doc = applyEffectToSelection(doc, ['a'], defaultEffect('drop-shadow'));
    doc = makeBlend(doc, ['a', 'b'], { ...defaultBlend(), steps: 2 });
    const svg = exportSvg(doc);
    expect((svg.match(/<path/g) ?? []).length).toBe(10);
    expect(svg).toContain('rasterEffectsResolution');
  });
});
