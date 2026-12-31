/**
 * Image slice 33 (§48): server type & shape engine — live document
 * type/shape/frame report, shape+warp preview, deterministic
 * verification probes per catalogue case.
 * Pure rules live in plugins/image/functions/image-typeshape.ts.
 */
import {
  applyCapsMode,
  booleanCoverage,
  capsFontSize,
  characterMetrics,
  clampJustification,
  dashSegments,
  frameFit,
  hyphenationPoints,
  paragraphLayout,
  polygonArea,
  resizeLiveShape,
  shapeCss,
  shapeOutline,
  shapeSvg,
  snapPoint,
  strokeAlignOffset,
  TYPE_SHAPE_CASES,
  typeOnPath,
  warpTextPoint,
  wrapMeasured,
} from '@dockflow/plugin-image/functions/image-typeshape';
import type { ImageDocument } from './image-core';
import { renderShapeLayer, renderTextLayer, wrapParagraph } from './image-type-shape';

/** Character-metrics probe input size (px). */
const CHARACTER_METRICS_PROBE_FONT_SIZE_PX = 20;

export async function typeShapeReport(doc: ImageDocument) {
  const textLayers = doc.layers.filter((l) => l.kind === 'text' && l.text);
  const shapeLayers = doc.layers.filter((l) => l.kind === 'shape' && l.shape);
  const frameLayers = doc.layers.filter((l) => l.kind === 'frame' && l.frame);
  const overflow: { layer: string; overflow: string }[] = [];
  for (const layer of textLayers) {
    const wrapped = await wrapParagraph(layer.text!);
    if (wrapped.overflow) overflow.push({ layer: layer.name, overflow: wrapped.overflow });
  }
  return {
    width: doc.width,
    height: doc.height,
    layers: doc.layers.length,
    textLayers: textLayers.length,
    shapeLayers: shapeLayers.length,
    frameLayers: frameLayers.length,
    fonts: [...new Set(textLayers.map((l) => l.text!.fontFamily))],
    warpStyles: [...new Set(textLayers.map((l) => l.text!.warp?.style ?? 'none'))],
    shapeKinds: [...new Set(shapeLayers.map((l) => l.shape!.shape))],
    paragraphType: textLayers.filter((l) => (l.text!.boxWidth ?? 0) > 0).length,
    pointType: textLayers.filter((l) => !(l.text!.boxWidth ?? 0)).length,
    overflow,
  };
}

export async function typeShapePreview(
  doc: ImageDocument,
  input: {
    shape: 'rounded-rect' | 'ellipse' | 'star' | 'polygon';
    warp: 'arc' | 'bulge' | 'wave' | 'twist' | 'none';
    bend: number;
  },
) {
  const shapePng = await renderShapeLayer(doc, {
    shape: input.shape,
    x: doc.width * 0.15,
    y: doc.height * 0.2,
    width: doc.width * 0.7,
    height: doc.height * 0.6,
    radius: 32,
    points: 5,
    sides: 6,
    fill: {
      type: 'gradient',
      color: { r: 70, g: 120, b: 220 },
      colorB: { r: 160, g: 80, b: 200 },
      angle: 45,
    },
    stroke: { color: { r: 20, g: 20, b: 30 }, width: 4, dash: [14, 8] },
  });
  const text = await renderTextLayer(doc, {
    text: 'Dockflow',
    x: doc.width * 0.2,
    y: doc.height * 0.42,
    boxWidth: doc.width * 0.6,
    fontFamily: 'Noto Sans',
    fontSize: Math.max(24, doc.width / 10),
    color: { r: 255, g: 255, b: 255 },
    bold: true,
    align: 'center',
    warp: input.warp === 'none' ? undefined : { style: input.warp, bend: input.bend },
  });
  return {
    shape: input.shape,
    warp: input.warp,
    bend: input.bend,
    shapePngBase64: shapePng,
    textPngBase64: text.pngBase64,
    overflow: text.overflow,
  };
}

const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;
interface ProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}
const result = (id: string, pass: boolean, evidence: string): ProbeResult => ({
  id,
  pass,
  evidence,
});

const words = (list: [string, number][]) => list.map(([text, width]) => ({ text, width }));

export function typeShapeProbe(id: string): ProbeResult {
  switch (id) {
    case 'point-paragraph': {
      const input = words([
        ['one', 30],
        ['two', 30],
        ['three', 50],
        ['four', 40],
      ]);
      const point = wrapMeasured(input, { boxWidth: 0, spaceWidth: 10 });
      const para = wrapMeasured(input, {
        boxWidth: 80,
        spaceWidth: 10,
        boxHeight: 30,
        lineHeightPx: 20,
      });
      return result(
        id,
        point.lines.length === 1 &&
          near(point.lineWidths[0]!, 180) &&
          para.visibleLines === 1 &&
          para.overflow.length > 0,
        `point width ${point.lineWidths[0]}, paragraph visible ${para.visibleLines}, overflow "${para.overflow}"`,
      );
    }
    case 'character-metrics': {
      const m = characterMetrics({
        measuredWidth: 100,
        glyphCount: 5,
        fontSize: CHARACTER_METRICS_PROBE_FONT_SIZE_PX,
        tracking: 2,
        leadingMultiple: 1.5,
        baselineShift: 3,
        horizontalScale: 120,
        verticalScale: 80,
        topY: 10,
      });
      const caps = applyCapsMode('hello world', 'title');
      return result(
        id,
        near(m.advance, 108) &&
          near(m.leadingPx, 30) &&
          near(m.baselineY, 27) &&
          caps === 'Hello World' &&
          near(capsFontSize(CHARACTER_METRICS_PROBE_FONT_SIZE_PX, 'small'), 16),
        `advance ${m.advance}, leading ${m.leadingPx}, baseline ${m.baselineY}, caps "${caps}"`,
      );
    }
    case 'paragraph-layout': {
      const lines = paragraphLayout({
        lineWidths: [60, 40],
        wordCounts: [3, 2],
        boxX: 10,
        boxY: 0,
        boxWidth: 100,
        align: 'justify',
        firstLineIndent: 20,
        lineHeightPx: 20,
      });
      const centred = paragraphLayout({
        lineWidths: [40],
        wordCounts: [2],
        boxX: 10,
        boxY: 0,
        boxWidth: 100,
        align: 'center',
        lineHeightPx: 20,
      });
      return result(
        id,
        near(lines[0]!.x, 30) &&
          near(lines[0]!.extraWordSpacing, 10) &&
          near(lines[1]!.extraWordSpacing, 0) &&
          near(centred[0]!.x, 40),
        `justify x ${lines[0]!.x} extra ${lines[0]!.extraWordSpacing}, centred x ${centred[0]!.x}`,
      );
    }
    case 'hyphenation': {
      const points = hyphenationPoints('hyphenation');
      const clamped = clampJustification({ word: 200, letter: 9, glyph: 90 });
      return result(
        id,
        points.length > 0 && clamped.word === 133 && clamped.letter === 3 && clamped.glyph === 97,
        `split points ${points.join(',')}, clamped ${JSON.stringify(clamped)}`,
      );
    }
    case 'type-on-path': {
      const path = [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
      ];
      const placed = typeOnPath('AB', [20, 20], path);
      const flipped = typeOnPath('AB', [20, 20], path, { flip: true });
      return result(
        id,
        near(placed[0]!.x, 10) &&
          near(placed[1]!.x, 30) &&
          near(flipped[0]!.x, 100) &&
          near(flipped[0]!.angleDeg, 270),
        `placed ${placed.map((p) => `${p.char}@${p.x},${p.y}`).join(' ')}, flipped first x ${flipped[0]!.x}`,
      );
    }
    case 'warp-text': {
      const identity = warpTextPoint('bulge', 0.3, 0.7, 0);
      const arched = warpTextPoint('arch', 0.5, 0.5, 1);
      const waved = warpTextPoint('wave', 0.25, 0.5, 1);
      return result(
        id,
        near(identity.u, 0.3) && near(identity.v, 0.7) && arched.v < 0.5 && waved.v > 0.5,
        `identity ${identity.u},${identity.v}; arch centre v ${arched.v}; wave v ${waved.v}`,
      );
    }
    case 'shape-geometry': {
      const rect = shapeOutline({ shape: 'rect', x: 0, y: 0, width: 40, height: 30 });
      const rounded = shapeOutline({
        shape: 'rounded-rect',
        x: 0,
        y: 0,
        width: 100,
        height: 60,
        radius: [20, 0, 20, 0],
      });
      const star = shapeOutline({ shape: 'star', x: 0, y: 0, width: 100, height: 100, points: 5 });
      const line = shapeOutline({
        shape: 'line',
        x: 0,
        y: 0,
        width: 100,
        height: 0,
        arrowEnd: true,
        arrowLength: 20,
        arrowWidth: 12,
        arrowConcavity: 0.5,
      });
      return result(
        id,
        near(polygonArea(rect), 1200) &&
          rounded.length === 20 &&
          star.length === 10 &&
          line.length === 6,
        `rect area ${polygonArea(rect)}, rounded pts ${rounded.length}, star pts ${star.length}, line pts ${line.length}`,
      );
    }
    case 'live-shape-properties': {
      const resized = resizeLiveShape(
        { shape: 'rounded-rect', x: 0, y: 0, width: 100, height: 100, radius: 20 },
        { width: 50.4, height: 200 },
        { linkRadii: true, snapToPixel: true },
      );
      const snapped = snapPoint({ x: 10.2, y: 20.8 }, { alignEdges: true });
      return result(
        id,
        resized.width === 50 &&
          near(resized.radii[0], 10) &&
          near(snapped.x, 10.5) &&
          near(snapped.y, 21.5),
        `resized ${resized.width}x${resized.height} radius ${resized.radii[0]}, snapped ${snapped.x},${snapped.y}`,
      );
    }
    case 'fill-stroke': {
      const segments = dashSegments(100, [10, 10], 5);
      const total = segments.reduce((s, seg) => s + (seg.end - seg.start), 0);
      return result(
        id,
        segments.length === 6 &&
          near(total, 50) &&
          strokeAlignOffset('inside', 8) === -4 &&
          strokeAlignOffset('outside', 8) === 4,
        `${segments.length} dash segments totalling ${total}, align offsets ±4`,
      );
    }
    case 'path-operations': {
      const a = shapeOutline({ shape: 'rect', x: 0, y: 0, width: 40, height: 40 });
      const b = shapeOutline({ shape: 'rect', x: 20, y: 20, width: 40, height: 40 });
      const combine = booleanCoverage(a, b, 'combine');
      const intersect = booleanCoverage(a, b, 'intersect');
      const subtract = booleanCoverage(a, b, 'subtract');
      const exclude = booleanCoverage(a, b, 'exclude');
      return result(
        id,
        combine === 2800 && intersect === 400 && subtract === 1200 && exclude === 2400,
        `combine ${combine}, intersect ${intersect}, subtract ${subtract}, exclude ${exclude}`,
      );
    }
    case 'frame-fit': {
      const cover = frameFit(
        { width: 200, height: 100 },
        { x: 0, y: 0, width: 100, height: 100 },
        'cover',
      );
      const contain = frameFit(
        { width: 200, height: 100 },
        { x: 0, y: 0, width: 100, height: 100 },
        'contain',
      );
      return result(
        id,
        near(cover.scale, 1) &&
          near(cover.crop.x, 50) &&
          near(cover.crop.width, 100) &&
          near(contain.rect.height, 50) &&
          near(contain.rect.y, 25),
        `cover crop x ${cover.crop.x} w ${cover.crop.width}; contain rect y ${contain.rect.y} h ${contain.rect.height}`,
      );
    }
    case 'copy-svg-css': {
      const spec = {
        shape: 'rounded-rect' as const,
        x: 0,
        y: 0,
        width: 120,
        height: 80,
        radius: 16,
      };
      const svg = shapeSvg(spec, { fill: '#4682dc', stroke: '#14141e', strokeWidth: 2 });
      const css = shapeCss(spec, { fill: '#4682dc' });
      return result(
        id,
        svg.includes('<svg') &&
          svg.includes('viewBox="0 0 120 80"') &&
          css.includes('border-radius: 16px 16px 16px 16px;'),
        `svg ${svg.length} chars, css radius line present`,
      );
    }
    default:
      throw new Error(`unknown type-shape case: ${id}`);
  }
}

export function verifyTypeShape() {
  const results = TYPE_SHAPE_CASES.map((entry) => typeShapeProbe(entry.id));
  return {
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    results,
  };
}
