import { describe, expect, test } from 'bun:test';
import { defaultText } from '../../../packages/client/src/lib/blender/default-text';
import type { ShapedTextGlyph } from '../../../packages/client/src/lib/blender/evaluate-text';
import { evaluateTextMesh } from '../../../packages/client/src/lib/blender/evaluate-text-mesh';
import { layoutText } from '../../../packages/client/src/lib/blender/layout-text';
import { meshStatistics } from '../../../packages/client/src/lib/blender/mesh-statistics';
import type { BlenderText } from '../../../packages/client/src/lib/blender/scene-types';
import { textStatistics } from '../../../packages/client/src/lib/blender/text-statistics';
import { textToCurve } from '../../../packages/client/src/lib/blender/text-to-curve';
import { wrapGlyphParagraph } from '../../../packages/client/src/lib/blender/wrap-glyph-paragraph';

const square = (x0: number, y0: number, x1: number, y1: number) => ({
  closed: true,
  anchors: [
    { point: { x: x0, y: y0 } },
    { point: { x: x1, y: y0 } },
    { point: { x: x1, y: y1 } },
    { point: { x: x0, y: y1 } },
  ],
});

/** Ring glyph like "O": outer 0.6×0.7, counter 0.2×0.3. */
const ring: ShapedTextGlyph = {
  subpaths: [square(0, 0, 0.6, 0.7), square(0.2, 0.2, 0.4, 0.5)],
  advance: 0.7,
};
const space: ShapedTextGlyph = { subpaths: [], advance: 0.3, isSpace: true };
const lines = (glyphs: ShapedTextGlyph[]) => [{ glyphs, paragraphEnd: true }];
const text = (patch: Partial<BlenderText> = {}): BlenderText => ({
  ...defaultText('O'),
  ...patch,
});

describe('blender text evaluation', () => {
  test('extruded ring volume is analytic and manifold', () => {
    const mesh = evaluateTextMesh(text({ extrudeDepth: 0.2 }), lines([ring]));
    const stats = meshStatistics(mesh);
    // (0.6*0.7 - 0.2*0.3) * 0.2 = 0.072
    expect(Math.abs(stats.volume - 0.072)).toBeLessThan(1e-9);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.looseVertices).toBe(0);
  });

  test('stem glyph with collinear diagonal vertices extrudes manifold', () => {
    // DejaVu Sans "k" outline: the inner stem edge x=0.1812 carries
    // vertices at y=0, 0.2671, 0.311 and 0.7598, so cap diagonals
    // along that line pass through other contour vertices. Clipping
    // such an ear leaves cap holes and non-manifold edges.
    const stem: ShapedTextGlyph = {
      advance: 0.65,
      subpaths: [
        {
          closed: true,
          anchors: [
            [0.0908, 0.7598],
            [0.0908, 0],
            [0.1812, 0],
            [0.1812, 0.2671],
            [0.459, 0],
            [0.5762, 0],
            [0.2739, 0.291],
            [0.564, 0.5469],
            [0.4492, 0.5469],
            [0.1812, 0.311],
            [0.1812, 0.7598],
          ].map(([x, y]) => ({ point: { x: x as number, y: y as number } })),
        },
      ],
    };
    const mesh = evaluateTextMesh(text({ extrudeDepth: 0.1, bevelDepth: 0.01 }), lines([stem]));
    const stats = meshStatistics(mesh);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.looseVertices).toBe(0);
    expect(stats.volume).toBeGreaterThan(0);
  });

  test('flat fill modes control caps', () => {
    expect(evaluateTextMesh(text(), lines([ring])).faces.length).toBe(8);
    expect(
      evaluateTextMesh(text({ fillMode: 'none', extrudeDepth: 0.2 }), lines([ring])).faces.length,
    ).toBe(8); // 4 outer + 4 counter walls, no caps;
    const back = evaluateTextMesh(text({ fillMode: 'back' }), lines([ring]));
    expect(back.faces.length).toBe(8);
  });

  test('bevel expands volume and stays manifold', () => {
    const plain = textStatistics(text({ extrudeDepth: 0.2 }), lines([ring]));
    const bevelled = evaluateTextMesh(
      text({ extrudeDepth: 0.2, bevelDepth: 0.05, bevelResolution: 2 }),
      lines([ring]),
    );
    const stats = meshStatistics(bevelled);
    expect(stats.volume).toBeGreaterThan(plain.volume);
    expect(stats.nonManifoldEdges).toBe(0);
  });

  test('offset fattens and thins the glyph', () => {
    const base = textStatistics(text({ extrudeDepth: 0.2 }), lines([ring])).volume;
    const fat = textStatistics(text({ extrudeDepth: 0.2, offset: 0.05 }), lines([ring])).volume;
    const thin = textStatistics(text({ extrudeDepth: 0.2, offset: -0.05 }), lines([ring])).volume;
    expect(fat).toBeGreaterThan(base);
    expect(thin).toBeLessThan(base);
    expect(thin).toBeGreaterThan(0);
  });

  test('alignment, spacing and shear move glyph origins', () => {
    const centred = layoutText(text({ alignX: 'center', textBoxWidth: 2 }), lines([ring]));
    expect(centred.placed[0]?.x).toBeCloseTo((2 - 0.7) / 2, 9);
    const spaced = layoutText(text({ characterSpacing: 2 }), lines([ring, ring]));
    expect(spaced.placed[1]?.x).toBeCloseTo(1.4, 9);
    const sheared = evaluateTextMesh(text({ shear: 0.5 }), lines([ring]));
    const topX = Math.max(...sheared.vertices.map((v) => v[0]));
    expect(topX).toBeCloseTo(0.6 + 0.5 * 0.7, 9);
  });

  test('wrap breaks at spaces and justify stretches them', () => {
    const wrapped = wrapGlyphParagraph(text({ textBoxWidth: 1.8 }), [
      ring,
      space,
      ring,
      space,
      ring,
    ]);
    expect(wrapped.length).toBe(2);
    expect(wrapped[0]?.paragraphEnd).toBe(false);
    const justified = layoutText(text({ alignX: 'justify', textBoxWidth: 1.8 }), wrapped);
    // Second glyph of line 1 ends flush with the box right edge.
    const second = justified.placed[2];
    expect((second?.x ?? 0) + 0.7).toBeCloseTo(1.8, 9);
  });

  test('follow curve bends text along the path', () => {
    const path: Array<[number, number, number]> = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
    ];
    const mesh = evaluateTextMesh(text({ extrudeDepth: 0.1 }), lines([ring, ring]), path);
    const maxY = Math.max(...mesh.vertices.map((v) => v[1]));
    expect(maxY).toBeGreaterThan(0.5); // second glyph rounds the corner upward
    expect(meshStatistics(mesh).volume).toBeGreaterThan(0);
  });

  test('convert to curve keeps outer and counter splines', () => {
    const curve = textToCurve(text({ extrudeDepth: 0.2 }), lines([ring]));
    expect(curve.splines.length).toBe(2);
    expect(curve.splines.every((spline) => spline.cyclic)).toBe(true);
    expect(curve.extrudeDepth).toBe(0.2);
  });

  test('bezier outlines flatten by resolution', () => {
    const blob: ShapedTextGlyph = {
      advance: 1,
      subpaths: [
        {
          closed: true,
          anchors: [
            { point: { x: 0.5, y: 0 }, outHandle: { x: 1, y: 0 }, inHandle: { x: 0, y: 0 } },
            { point: { x: 1, y: 0.5 }, outHandle: { x: 1, y: 1 }, inHandle: { x: 1, y: 0 } },
            { point: { x: 0.5, y: 1 }, outHandle: { x: 0, y: 1 }, inHandle: { x: 1, y: 1 } },
            { point: { x: 0, y: 0.5 }, outHandle: { x: 0, y: 0 }, inHandle: { x: 0, y: 1 } },
          ],
        },
      ],
    };
    const coarse = evaluateTextMesh(text({ resolution: 2 }), lines([blob]));
    const fine = evaluateTextMesh(text({ resolution: 12 }), lines([blob]));
    expect(fine.vertices.length).toBeGreaterThan(coarse.vertices.length);
  });
});
