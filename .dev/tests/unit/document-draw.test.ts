import { describe, expect, test } from 'bun:test';
import { addPen } from '@dockflow/plugin-document/functions/add-pen';
import { applyInkToShape } from '@dockflow/plugin-document/functions/apply-ink-to-shape';
import {
  BUILTIN_PENS,
  type DocumentDrawing,
  type InkStroke,
} from '@dockflow/plugin-document/functions/draw';
import { drawingSvg } from '@dockflow/plugin-document/functions/drawing-svg';
import { drawingToInkMl } from '@dockflow/plugin-document/functions/drawing-to-ink-ml';
import { drawingTypst } from '@dockflow/plugin-document/functions/drawing-typst';
import { eraseInk } from '@dockflow/plugin-document/functions/erase-ink';
import { formatInk } from '@dockflow/plugin-document/functions/format-ink';
import { inkToShape } from '@dockflow/plugin-document/functions/ink-to-shape';
import { lassoSelect } from '@dockflow/plugin-document/functions/lasso-select';
import { normalizeDocumentDrawing } from '@dockflow/plugin-document/functions/normalize-document-drawing';
import { normalizePenSet } from '@dockflow/plugin-document/functions/normalize-pen-set';
import { parseInkMl } from '@dockflow/plugin-document/functions/parse-ink-ml';
import { pressureWidthFactor } from '@dockflow/plugin-document/functions/pressure-width-factor';
import { recognizeMath } from '@dockflow/plugin-document/functions/recognize-math';
import { recognizeText } from '@dockflow/plugin-document/functions/recognize-text';
import { removePen } from '@dockflow/plugin-document/functions/remove-pen';
import { replayDurationMs } from '@dockflow/plugin-document/functions/replay-duration-ms';
import { replayStrokes } from '@dockflow/plugin-document/functions/replay-strokes';
import { snapToRuler } from '@dockflow/plugin-document/functions/snap-to-ruler';
import { blockToTypst } from '@dockflow/server/tiptap-typst/block-to-typst';
import { parseTypstDocument } from '@dockflow/server/tiptap-typst/parse-typst-document';

const stroke = (
  id: string,
  points: [number, number][],
  patch: Partial<InkStroke> = {},
): InkStroke => ({
  id,
  pen: 'ballpoint',
  colour: '#1a1a2e',
  widthMm: 0.5,
  opacity: 1,
  effect: 'none',
  points: points.map(([x, y], i) => ({ x, y, pressure: 0.5, t: i * 100 })),
  ...patch,
});

const drawing = (strokes: InkStroke[]): DocumentDrawing =>
  normalizeDocumentDrawing({ widthCm: 15, heightCm: 8, strokes });

describe('document draw model', () => {
  test('normalisation repairs junk and dedupes stroke ids', () => {
    const result = normalizeDocumentDrawing({
      widthCm: 999,
      wrap: 'bogus',
      strokes: [
        stroke('a', [
          [0, 0],
          [10, 10],
        ]),
        stroke('a', [
          [0, 0],
          [5, 5],
        ]),
        { points: [] },
        'junk',
      ],
    });
    expect(result.widthCm).toBe(40);
    expect(result.wrap).toBe('inline');
    expect(result.strokes.map((s) => s.id)).toEqual(['a', 'a-2']);
  });

  test('custom pen set add/remove keeps at least one pen', () => {
    const pens = addPen(BUILTIN_PENS, {
      name: 'My pen',
      pen: 'brush',
      colour: '#ff0000',
      widthMm: 2,
      opacity: 0.8,
    });
    expect(pens).toHaveLength(BUILTIN_PENS.length + 1);
    expect(pens[pens.length - 1]!.id).toBe('my-pen');
    expect(removePen(pens, 'my-pen')).toHaveLength(BUILTIN_PENS.length);
    expect(removePen([pens[0]!], pens[0]!.id)).toHaveLength(1);
    expect(normalizePenSet('junk')).toHaveLength(BUILTIN_PENS.length);
  });

  test('pressure response differs per pen kind', () => {
    expect(pressureWidthFactor('brush', 1)).toBeGreaterThan(pressureWidthFactor('brush', 0.1));
    expect(pressureWidthFactor('highlighter', 0.1)).toBe(1);
    expect(pressureWidthFactor('ballpoint', 1)).toBeLessThan(pressureWidthFactor('brush', 1));
  });
});

describe('erasers, lasso, format, ruler, replay', () => {
  const line = stroke('line', [
    [0, 10],
    [10, 10],
    [20, 10],
    [30, 10],
    [40, 10],
  ]);
  const other = stroke('other', [
    [0, 50],
    [40, 50],
  ]);

  test('stroke eraser removes touched stroke only', () => {
    const result = eraseInk(drawing([line, other]), 'stroke', { x: 20, y: 10 }, 3);
    expect(result.strokes.map((s) => s.id)).toEqual(['other']);
  });

  test('point eraser splits the stroke', () => {
    const result = eraseInk(drawing([line]), 'point', { x: 20, y: 10 }, 3);
    expect(result.strokes).toHaveLength(2);
    expect(result.strokes[0]!.points.map((p) => p.x)).toEqual([0, 10]);
    expect(result.strokes[1]!.points.map((p) => p.x)).toEqual([30, 40]);
  });

  test('segment eraser removes crossing segments', () => {
    const result = eraseInk(drawing([line]), 'segment', { x: 15, y: 10 }, 2);
    const xs = result.strokes.flatMap((s) => s.points.map((p) => p.x));
    expect(xs).toEqual([0, 30, 40]);
  });

  test('lasso selects strokes inside the polygon', () => {
    const ids = lassoSelect(drawing([line, other]), [
      { x: -5, y: 5 },
      { x: 45, y: 5 },
      { x: 45, y: 15 },
      { x: -5, y: 15 },
    ]);
    expect(ids).toEqual(['line']);
  });

  test('format ink applies to selected strokes', () => {
    const result = formatInk(drawing([line, other]), ['line'], {
      colour: '#ff0000',
      effect: 'glow',
    });
    expect(result.strokes[0]!.colour).toBe('#ff0000');
    expect(result.strokes[0]!.effect).toBe('glow');
    expect(result.strokes[1]!.colour).toBe('#1a1a2e');
  });

  test('ruler snap projects onto the ruler line', () => {
    const snapped = snapToRuler(
      [
        { x: 0, y: 0, pressure: 0.5, t: 0 },
        { x: 10, y: 4, pressure: 0.5, t: 1 },
        { x: 20, y: -3, pressure: 0.5, t: 2 },
      ],
      0,
    );
    expect(snapped.map((p) => p.y)).toEqual([0, 0, 0]);
    expect(snapped.map((p) => p.x)).toEqual([0, 10, 20]);
  });

  test('replay returns partial drawing by timestamp', () => {
    const doc = drawing([line, other]);
    expect(replayDurationMs(doc)).toBeGreaterThanOrEqual(800);
    const early = replayStrokes(doc, 150);
    expect(early.strokes).toHaveLength(1);
    expect(early.strokes[0]!.points.length).toBeLessThan(line.points.length);
    expect(replayStrokes(doc, 100_000).strokes).toHaveLength(2);
  });
});

describe('ink to shape', () => {
  test('classifies rectangle, oval, triangle, line', () => {
    const rect = stroke('r', [
      [10, 10],
      [50, 10],
      [50, 40],
      [10, 40],
      [10, 10],
    ]);
    expect(inkToShape([rect])?.shape).toBe('rectangle');
    const ovalPoints: [number, number][] = Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * 2 * Math.PI;
      return [30 + 20 * Math.cos(a), 25 + 15 * Math.sin(a)];
    });
    expect(inkToShape([stroke('o', ovalPoints)])?.shape).toBe('oval');
    const tri = stroke('t', [
      [30, 5],
      [55, 45],
      [5, 45],
      [30, 5],
    ]);
    expect(inkToShape([tri])?.shape).toBe('triangle');
    const lineStroke = stroke('l', [
      [0, 0],
      [20, 2],
      [40, 3],
    ]);
    expect(inkToShape([lineStroke])?.shape).toBe('line');
  });

  test('apply replaces selected strokes with idealised outline', () => {
    const rect = stroke('r', [
      [11, 9],
      [49, 11],
      [51, 39],
      [9, 41],
      [11, 9],
    ]);
    const result = applyInkToShape(drawing([rect]), ['r']);
    expect(result.strokes).toHaveLength(1);
    expect(result.strokes[0]!.points).toHaveLength(5);
  });
});

describe('recognition', () => {
  const scaled = (id: string, pts: [number, number][], dx = 0): InkStroke =>
    stroke(
      id,
      pts.map(([x, y]) => [x * 20 + dx, y * 20]),
    );

  test('ink to math recognises plus and equals', () => {
    const plus = [
      scaled('p1', [
        [0.5, 0.1],
        [0.5, 0.9],
      ]),
      scaled('p2', [
        [0.1, 0.5],
        [0.9, 0.5],
      ]),
    ];
    expect(recognizeMath(plus)[0]!.text).toBe('+');
    const equals = [
      scaled('e1', [
        [0.1, 0.35],
        [0.9, 0.35],
      ]),
      scaled('e2', [
        [0.1, 0.65],
        [0.9, 0.65],
      ]),
    ];
    expect(recognizeMath(equals)[0]!.text).toBe('=');
  });

  test('ink to text recognises printed capitals with segmentation', () => {
    const h = [
      scaled('h1', [
        [0, 0],
        [0, 1],
      ]),
      scaled('h2', [
        [1, 0],
        [1, 1],
      ]),
      scaled('h3', [
        [0, 0.5],
        [1, 0.5],
      ]),
    ];
    const i = [
      scaled(
        'i1',
        [
          [0.5, 0],
          [0.5, 1],
        ],
        40,
      ),
    ];
    expect(recognizeText([...h, ...i]).text).toBe('HI');
  });
});

describe('rendering and round-trips', () => {
  const doc = drawing([
    stroke(
      'a',
      [
        [0, 0],
        [50, 30],
      ],
      { pen: 'highlighter', colour: '#ffe600', widthMm: 4 },
    ),
    stroke(
      'b',
      [
        [10, 60],
        [60, 60],
      ],
      { effect: 'shadow' },
    ),
  ]);

  test('svg carries multiply blend for highlighter and effect filter', () => {
    const svg = drawingSvg(doc);
    expect(svg).toContain('mix-blend-mode:multiply');
    expect(svg).toContain('drop-shadow');
    expect(svg).toContain('viewBox="0 0 150 80"');
  });

  test('InkML round-trips strokes and metadata', () => {
    const parsed = parseInkMl(drawingToInkMl(doc));
    expect(parsed.strokes).toHaveLength(2);
    expect(parsed.strokes[0]!.pen).toBe('highlighter');
    expect(parsed.strokes[0]!.colour).toBe('#ffe600');
    expect(parsed.strokes[1]!.effect).toBe('shadow');
    expect(parsed.widthCm).toBe(15);
  });

  test('foreign InkML traces import as ink', () => {
    const parsed = parseInkMl(
      '<ink xmlns="http://www.w3.org/2003/InkML"><trace>0 0, 10 10, 20 5</trace></ink>',
    );
    expect(parsed.strokes).toHaveLength(1);
    expect(parsed.strokes[0]!.points).toHaveLength(3);
  });

  test('typst marker round-trips through serializer and parser', () => {
    const typst = blockToTypst(
      { type: 'documentDrawing', attrs: { drawing: doc } } as never,
      new Set(),
      0,
    );
    expect(typst).toContain('// dockflow-drawing:');
    expect(typst).toContain('#curve(');
    expect(drawingTypst(doc)).toContain('#box(width: 15cm');
    const parsed = parseTypstDocument(typst);
    const node = parsed.doc.content?.find((n) => n.type === 'documentDrawing');
    expect(node).toBeDefined();
    const restored = normalizeDocumentDrawing((node?.attrs as { drawing?: unknown })?.drawing);
    expect(restored.strokes).toHaveLength(2);
    expect(restored.strokes[0]!.pen).toBe('highlighter');
  });
});
