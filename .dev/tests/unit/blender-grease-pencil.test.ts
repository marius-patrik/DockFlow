import { describe, expect, test } from 'bun:test';
import {
  applyGreasePencilOperator,
  captureStroke,
  createGreasePencil,
  evaluateGreasePencil,
  floodFillGreasePencilRegion,
  GREASE_PENCIL_CATALOGUE,
  normalizeGreasePencils,
  pressureFactor,
  svgToStrokes,
} from '@dockflow/plugin-3d/functions/grease-pencil';
import { defaultSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';

describe('blender grease pencil', () => {
  test('presets: blank, stroke, monkey, line art', () => {
    const document = defaultSceneDocument();
    expect(createGreasePencil('blank').layers[0]?.keyframes[0]?.strokes.length).toBe(0);
    expect(createGreasePencil('stroke').layers[0]?.keyframes[0]?.strokes.length).toBe(1);
    expect(createGreasePencil('monkey').layers[0]?.keyframes[0]?.strokes.length).toBe(6);
    const lineArt = createGreasePencil('lineArt', document);
    expect(lineArt.layers[0]?.keyframes[0]?.strokes.length).toBe(1); // cube only
  });

  test('normalize repairs junk', () => {
    const document = defaultSceneDocument();
    document.greasePencils = [
      {
        id: 'gp',
        layers: [
          {
            id: 'l',
            opacity: 5,
            keyframes: [
              { frame: 10.6, strokes: [{ points: [{ position: [0, 0], radius: -1 }] }] },
              { frame: 11, strokes: [] },
            ],
          },
        ],
        materials: [],
      },
    ] as never;
    const [gp] = normalizeGreasePencils(document);
    expect(gp?.layers[0]?.opacity).toBe(1);
    expect(gp?.layers[0]?.keyframes.length).toBe(1); // deduped frame 11
    expect(gp?.materials.length).toBe(1);
    expect(gp?.activeLayerId).toBe('l');
  });

  test('draw, fill, erase point/stroke/soft', () => {
    const document = defaultSceneDocument();
    applyGreasePencilOperator(document, 'addObject', { preset: 'blank' });
    applyGreasePencilOperator(document, 'drawStroke', {
      frame: 1,
      brush: 'pen',
      positions: [
        [-1, 0, 0],
        [0, 0.5, 0],
        [1, 0, 0],
      ],
      pressures: [0.2, 1, 0.2],
    });
    let evaluation = evaluateGreasePencil(document, 1);
    expect(evaluation.strokeCount).toBe(1);
    expect(evaluation.pointCount).toBe(3);
    const points = evaluation.layers[0]?.strokes[0]?.points ?? [];
    expect(points[1]?.radius).toBeGreaterThan(points[0]?.radius ?? 0);
    applyGreasePencilOperator(document, 'drawStroke', {
      frame: 1,
      brush: 'fill',
      positions: [
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
      ],
    });
    evaluation = evaluateGreasePencil(document, 1);
    expect(evaluation.layers[0]?.strokes[1]?.cyclic).toBe(true);
    expect(evaluation.layers[0]?.strokes[1]?.fill).toBe(true);
    applyGreasePencilOperator(document, 'erase', {
      frame: 1,
      brush: 'eraserStroke',
      position: [-0.5, 0.25, 0],
      radius: 0.1,
    });
    expect(evaluateGreasePencil(document, 1).strokeCount).toBe(1);
    applyGreasePencilOperator(document, 'erase', {
      frame: 1,
      brush: 'eraserSoft',
      position: [0.5, 0.3, 0],
      radius: 2,
      strength: 3,
    });
    expect(evaluateGreasePencil(document, 1).strokeCount).toBe(0);
  });

  test('capture stabilizer, jitter determinism, pressure curves', () => {
    expect(pressureFactor('soft', 0.25)).toBeCloseTo(0.5);
    expect(pressureFactor('hard', 0.5)).toBeCloseTo(0.25);
    const positions: [number, number, number][] = [
      [0, 0, 0],
      [1, 1, 0],
      [2, 0, 0],
    ];
    const a = captureStroke(positions, [], 'chalk', { stabilizer: 0.5 }, 'm', { seed: 4 });
    const b = captureStroke(positions, [], 'chalk', { stabilizer: 0.5 }, 'm', { seed: 4 });
    expect(a.points[1]?.position).toEqual(b.points[1]?.position);
    expect(Math.abs(a.points[1]?.position[1] ?? 0)).toBeLessThan(1); // smoothed toward prev
  });

  test('keyframes hold, blank, duplicate, interpolation, onion', () => {
    const document = defaultSceneDocument();
    applyGreasePencilOperator(document, 'addObject', { preset: 'stroke' });
    applyGreasePencilOperator(document, 'duplicateKeyframe', { frame: 1, amount: 11 });
    applyGreasePencilOperator(document, 'sculptStroke', {
      frame: 11,
      sculptBrush: 'grab',
      position: [0, 0, 0],
      positions: [[2, 0, 0]],
      radius: 10,
      strength: 1,
    });
    expect(evaluateGreasePencil(document, 5).strokeCount).toBe(1); // hold
    applyGreasePencilOperator(document, 'updateSettings', {
      settings: { interpolate: true },
      onionSkinning: { enabled: true, before: 1, after: 1 },
    });
    const mid = evaluateGreasePencil(document, 6);
    const x = mid.layers[0]?.strokes[0]?.points[0]?.position[0] ?? 0;
    expect(x).toBeGreaterThan(-1);
    expect(x).toBeLessThan(1);
    expect(mid.ghosts.length).toBe(2);
    expect(mid.ghosts.map((ghost) => ghost.side).sort()).toEqual(['after', 'before']);
    applyGreasePencilOperator(document, 'insertKeyframe', { frame: 21, blank: true });
    expect(evaluateGreasePencil(document, 21).strokeCount).toBe(0);
    applyGreasePencilOperator(document, 'deleteKeyframe', { frame: 21 });
    expect(evaluateGreasePencil(document, 21).strokeCount).toBe(1);
  });

  test('layers, materials, lock refusal', () => {
    const document = defaultSceneDocument();
    applyGreasePencilOperator(document, 'addObject', { preset: 'blank' });
    applyGreasePencilOperator(document, 'addLayer', { name: 'Colour' });
    applyGreasePencilOperator(document, 'addMaterial', { name: 'Ink' });
    const gp = document.greasePencils?.[0];
    expect(gp?.layers.length).toBe(2);
    expect(gp?.materials.length).toBe(2);
    applyGreasePencilOperator(document, 'updateLayer', { layer: { lock: true } });
    expect(() =>
      applyGreasePencilOperator(document, 'drawStroke', {
        frame: 1,
        positions: [
          [0, 0, 0],
          [1, 1, 0],
        ],
      }),
    ).toThrow(/locked/);
  });

  test('modifiers evaluate: mirror, array, build, noise, simplify, thickness', () => {
    const document = defaultSceneDocument();
    applyGreasePencilOperator(document, 'addObject', { preset: 'stroke' });
    applyGreasePencilOperator(document, 'addModifier', { modifierType: 'mirror', params: [0, 1] });
    expect(evaluateGreasePencil(document, 1).strokeCount).toBe(2);
    applyGreasePencilOperator(document, 'addModifier', {
      modifierType: 'array',
      params: [3, 0.5, 0, 0],
    });
    expect(evaluateGreasePencil(document, 1).strokeCount).toBe(6);
    const before = evaluateGreasePencil(document, 1).pointCount;
    applyGreasePencilOperator(document, 'addModifier', { modifierType: 'simplify', params: [2] });
    expect(evaluateGreasePencil(document, 1).pointCount).toBeLessThan(before);
    applyGreasePencilOperator(document, 'addModifier', {
      modifierType: 'noise',
      params: [0.05, 3],
    });
    const noisy = evaluateGreasePencil(document, 1);
    expect(noisy.strokeCount).toBe(6);
    const radiusBefore = noisy.layers[0]?.strokes[0]?.points[0]?.radius ?? 0;
    applyGreasePencilOperator(document, 'addModifier', {
      modifierType: 'thickness',
      params: [2, 0],
    });
    expect(evaluateGreasePencil(document, 1).layers[0]?.strokes[0]?.points[0]?.radius).toBeCloseTo(
      radiusBefore * 2,
    );
    expect(GREASE_PENCIL_CATALOGUE.modifiers.length).toBe(24);
    expect(GREASE_PENCIL_CATALOGUE.effects.length).toBe(8);
  });

  test('sculpt, vertex paint, weight paint, clone', () => {
    const document = defaultSceneDocument();
    applyGreasePencilOperator(document, 'addObject', { preset: 'stroke' });
    applyGreasePencilOperator(document, 'vertexPaint', {
      frame: 1,
      position: [0, 0, 0],
      radius: 10,
      strength: 1,
      color: [1, 0, 0, 1],
    });
    applyGreasePencilOperator(document, 'weightPaint', {
      frame: 1,
      position: [0, 0, 0],
      radius: 10,
      strength: 1,
    });
    const points = evaluateGreasePencil(document, 1).layers[0]?.strokes[0]?.points ?? [];
    expect(points[0]?.color[0]).toBeGreaterThan(0.5);
    expect(points[0]?.weight).toBeGreaterThan(0);
    applyGreasePencilOperator(document, 'sculptStroke', {
      frame: 1,
      sculptBrush: 'clone',
      position: [0, 0, 0],
      radius: 10,
      amount: 1,
    });
    expect(evaluateGreasePencil(document, 1).strokeCount).toBe(2);
  });

  test('effects, convert, SVG round-trip', () => {
    const document = defaultSceneDocument();
    applyGreasePencilOperator(document, 'addObject', { preset: 'monkey' });
    applyGreasePencilOperator(document, 'addEffect', { effectType: 'glow', params: [0.5] });
    const evaluation = evaluateGreasePencil(document, 1);
    expect(evaluation.effects[0]?.type).toBe('glow');
    const converted = applyGreasePencilOperator(document, 'convertToMesh', { frame: 1 });
    expect(converted.converted?.vertices.length).toBe(evaluation.pointCount);
    expect(converted.converted?.faces.length).toBeGreaterThan(0);
    const exported = applyGreasePencilOperator(document, 'exportSvg', { frame: 1 });
    expect(exported.svg).toContain('<path');
    const imported = svgToStrokes(exported.svg ?? '', 'm');
    expect(imported.length).toBe(evaluation.strokeCount);
    applyGreasePencilOperator(document, 'importSvg', {
      frame: 1,
      svg: '<svg><polygon points="0,0 1,0 1,1"/></svg>',
    });
    expect(evaluateGreasePencil(document, 1).strokeCount).toBe(evaluation.strokeCount + 1);
  });

  test('raster fill respects boundaries, leakage and threshold', () => {
    const document = defaultSceneDocument();
    applyGreasePencilOperator(document, 'addObject', { preset: 'blank' });
    const outline = { brush: 'pen' as const, brushSettings: { stabilizer: 0, radius: 0.05 } };
    applyGreasePencilOperator(document, 'drawStroke', {
      frame: 1,
      ...outline,
      positions: [
        [-1, -1, 0],
        [1, -1, 0],
        [1, 1, 0],
        [0.2, 1, 0],
      ],
    });
    applyGreasePencilOperator(document, 'drawStroke', {
      frame: 1,
      ...outline,
      positions: [
        [-0.2, 1, 0],
        [-1, 1, 0],
        [-1, -1, 0],
      ],
    });
    // The 0.4 gap in the top edge leaks honestly and adds nothing.
    expect(() =>
      applyGreasePencilOperator(document, 'fillRegion', { frame: 1, position: [0, 0, 0] }),
    ).toThrow(/leaked/);
    expect(evaluateGreasePencil(document, 1).strokeCount).toBe(2);
    // Leakage fix bridges the gap ends and fills the enclosed region.
    const filled = applyGreasePencilOperator(document, 'fillRegion', {
      frame: 1,
      position: [0, 0, 0],
      fill: { leakageFix: 0.3 },
    });
    expect(filled.fill?.leaked).toBe(false);
    expect(filled.fill?.area).toBeGreaterThan(3);
    expect(filled.fill?.area).toBeLessThan(4);
    const strokes = evaluateGreasePencil(document, 1).layers[0]?.strokes ?? [];
    expect(strokes[2]?.fill).toBe(true);
    expect(strokes[2]?.cyclic).toBe(true);
    // Threshold dilates barriers, so the filled area shrinks.
    const barrier = strokes.slice(0, 2);
    const plain = floodFillGreasePencilRegion(barrier, { seed: [0, 0, 0], leakageFix: 0.3 });
    const thresholded = floodFillGreasePencilRegion(barrier, {
      seed: [0, 0, 0],
      leakageFix: 0.3,
      threshold: 0.2,
    });
    expect(thresholded.area).toBeLessThan(plain.area);
    // Dilate grows and erode shrinks the region in the documented direction.
    const dilated = floodFillGreasePencilRegion(barrier, {
      seed: [0, 0, 0],
      leakageFix: 0.3,
      dilate: 2,
    });
    const eroded = floodFillGreasePencilRegion(barrier, {
      seed: [0, 0, 0],
      leakageFix: 0.3,
      erode: 2,
    });
    expect(dilated.area).toBeGreaterThan(plain.area);
    expect(eroded.area).toBeLessThan(plain.area);
  });

  test('texture brushes catalogue, draw, evaluate and persist', () => {
    expect(GREASE_PENCIL_CATALOGUE.brushes).toContain('texture');
    expect(GREASE_PENCIL_CATALOGUE.brushes).toContain('textureFill');
    expect(GREASE_PENCIL_CATALOGUE.texturePatterns).toContain('checker');
    const document = defaultSceneDocument();
    applyGreasePencilOperator(document, 'addObject', { preset: 'blank' });
    applyGreasePencilOperator(document, 'drawStroke', {
      frame: 1,
      brush: 'texture',
      positions: [
        [0, 0, 0],
        [0.5, 0, 0],
        [1, 0, 0],
        [1.5, 0, 0],
        [2, 0, 0],
      ],
      brushSettings: {
        stabilizer: 0,
        texture: { pattern: 'checker', placement: 'stroke', scale: 2, opacity: 1, strength: 1 },
      },
    });
    // Placement persists on the document stroke.
    const stored = document.greasePencils?.[0]?.layers[0]?.keyframes[0]?.strokes[0];
    expect(stored?.texture?.pattern).toBe('checker');
    expect(stored?.texture?.placement).toBe('stroke');
    // Stroke placement: U is arc length, so it grows along the stroke.
    const evaluated = evaluateGreasePencil(document, 1).layers[0]?.strokes[0];
    const us = (evaluated?.points ?? []).map((entry) => entry.uv[0]);
    expect(us[4]).toBeGreaterThan(us[1] ?? 0);
    // Checker texture is applied at evaluation: alternating opacity,
    // while the stored base opacity stays untextured.
    const opacities = (evaluated?.points ?? []).map((entry) => entry.opacity);
    expect(Math.max(...opacities)).toBeGreaterThan(Math.min(...opacities) * 2);
    expect(stored?.points.every((entry) => entry.opacity === stored.points[0]?.opacity)).toBe(true);
    // Re-evaluation is stable (texture is not baked twice).
    const again = evaluateGreasePencil(document, 1).layers[0]?.strokes[0];
    expect(again?.points.map((entry) => entry.opacity)).toEqual(opacities);
    // Opacity caps and strength blends in the documented direction.
    const capped = captureStroke(
      [
        [0, 0, 0],
        [1, 0, 0],
      ],
      [],
      'texture',
      { stabilizer: 0, texture: { pattern: 'checker', scale: 2, opacity: 0.5, strength: 0 } },
      'm',
    );
    expect(capped.texture?.opacity).toBe(0.5);
    // World placement stores XY as UV; textureFill closes and fills.
    applyGreasePencilOperator(document, 'drawStroke', {
      frame: 1,
      brush: 'textureFill',
      positions: [
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
      ],
      brushSettings: { stabilizer: 0, texture: { pattern: 'dots', placement: 'world' } },
    });
    const fillStroke = evaluateGreasePencil(document, 1).layers[0]?.strokes[1];
    expect(fillStroke?.cyclic).toBe(true);
    expect(fillStroke?.fill).toBe(true);
    expect(fillStroke?.texture?.placement).toBe('world');
    expect(fillStroke?.points[1]?.uv).toEqual([1, 0]);
    // Existing untextured brushes are unchanged by texture evaluation.
    applyGreasePencilOperator(document, 'drawStroke', {
      frame: 1,
      brush: 'pen',
      positions: [
        [0, 2, 0],
        [1, 2, 0],
      ],
    });
    const pen = evaluateGreasePencil(document, 1).layers[0]?.strokes[2];
    expect(pen?.texture).toBeUndefined();
    expect(pen?.points[0]?.uv).toEqual([0, 0]);
  });
});
