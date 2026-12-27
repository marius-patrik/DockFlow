import { createDocument, defaultAppearance, newId } from '../src/lib/illustrator/model';
import { exportSvg, importSvg, parsePathData } from '../src/lib/illustrator/svg';

let failures = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}`);
  if (!ok) failures++;
};
const doc = importSvg(
  `<svg viewBox="0 0 400 300"><g transform="translate(10 20)"><rect x="0" y="0" width="100" height="50" fill="#ff0000"/><circle cx="200" cy="100" r="40" fill="none" stroke="#0000ff" stroke-width="3"/><path d="M 0 200 C 50 150, 100 250, 150 200 L 200 200 Z" fill="#00ff00"/><text x="20" y="280" font-size="24">Hello</text></g></svg>`,
);
check('import nodes', doc.nodes.length === 4);
check('artboard from viewBox', doc.artboards[0].width === 400 && doc.artboards[0].height === 300);
check('transform applied', JSON.stringify(doc.nodes[0]).includes('"x":10'));
const svg = exportSvg(doc);
check('export svg', svg.includes('<svg') && svg.includes('<path') && svg.includes('Hello'));
const roundTrip = importSvg(svg);
check('round trip nodes', roundTrip.nodes.length >= 3);
check('path parse cubic', parsePathData('M0 0 C10 0 10 10 20 10 Z')[0].closed);
check('path parse relative', parsePathData('m10 10 l20 0 v20 h-20 z')[0].anchors.length === 4);

// Clipper2 boolean through the same WASM the server router uses.
// clipper2-wasm ships no types; type the slice this smoke uses (mirrors
// the ClipperModule interface in src/server/illustrator.ts).
interface ClipperPaths {
  push_back(value: unknown): void;
  size(): number;
  get(index: number): { size(): number };
}
interface ClipperModule {
  PathsD: new () => ClipperPaths;
  PathD: new () => { push_back(value: unknown): void };
  PointD: new (x: number, y: number, z: number) => unknown;
  FillRule: { NonZero: unknown };
  UnionD(a: unknown, b: unknown, fill: unknown, precision: number): ClipperPaths;
  DifferenceD(a: unknown, b: unknown, fill: unknown, precision: number): ClipperPaths;
}
const clipperSpecifier: string = 'clipper2-wasm/dist/es/clipper2z.js';
const clipperModule = (await import(clipperSpecifier)) as {
  default: () => Promise<ClipperModule>;
};
const c = await clipperModule.default();
const mk = (rings: [number, number][][]) => {
  const paths = new c.PathsD();
  for (const ring of rings) {
    const path = new c.PathD();
    for (const [x, y] of ring) path.push_back(new c.PointD(x, y, 0));
    paths.push_back(path);
  }
  return paths;
};
const union = c.UnionD(
  mk([
    [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ],
  ]),
  mk([
    [
      [5, 5],
      [15, 5],
      [15, 15],
      [5, 15],
    ],
  ]),
  c.FillRule.NonZero,
  3,
);
check('clipper2 union one ring', union.size() === 1 && union.get(0).size() === 8);
const difference = c.DifferenceD(
  mk([
    [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ],
  ]),
  mk([
    [
      [2, 2],
      [8, 2],
      [8, 8],
      [2, 8],
    ],
  ]),
  c.FillRule.NonZero,
  3,
);
check('clipper2 difference hole', difference.size() === 2);

// HarfBuzz shaping with a system font (server path).
import { existsSync, readFileSync } from 'node:fs';

const fontPath = [
  '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
].find((p) => existsSync(p));
if (fontPath) {
  const hb = await import('harfbuzzjs');
  const data = readFileSync(fontPath);
  const blob = new hb.Blob(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  const face = new hb.Face(blob, 0);
  const font = new hb.Font(face);
  const buffer = new hb.Buffer();
  buffer.addText('ffi AV');
  buffer.guessSegmentProperties();
  hb.shape(font, buffer);
  const infos = buffer.getGlyphInfos();
  check('harfbuzz shapes glyphs', infos.length > 0 && infos.length <= 6);
  check('harfbuzz glyph outline', font.glyphToPath(infos[0].codepoint).length > 0);
} else {
  console.log('skip harfbuzz (no system font)');
}
const fresh = createDocument();
fresh.nodes.push({
  kind: 'shape',
  id: newId(),
  name: 'rect',
  shape: 'rect',
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  appearance: defaultAppearance(),
  visible: true,
  locked: false,
});
check('export shape as path', exportSvg(fresh).includes('M 0 0'));
if (failures) process.exit(1);
console.log('illustrator smoke: all ok');

import { dashPolyline, strokePolygons } from '../src/components/illustrator/webgpu-renderer';
// --- Slice 2: appearance stack, colour, gradients/patterns, stroke ------
import {
  addAppearanceItem,
  addUsedColorsToSwatches,
  applyGraphicStyle,
  BUILTIN_GRAPHIC_STYLES,
  deleteUnusedSwatches,
  paintColorAt,
  proxyPaint,
  recolorDocument,
  remapDocumentColors,
  setProxyPaint,
  usedColors,
} from '../src/lib/illustrator/appearance';
import {
  contrastRatio,
  harmonyColors,
  hexToCmyk,
  hexToHsb,
  hsbToHex,
} from '../src/lib/illustrator/colour';
import { fillItem, normalizeDocument, solidPaint, strokeItem } from '../src/lib/illustrator/model';

const legacy = normalizeDocument({
  version: 1,
  name: 'legacy',
  artboards: [{ id: 'a', name: 'A', x: 0, y: 0, width: 100, height: 100 }],
  nodes: [
    {
      kind: 'shape',
      id: 'n1',
      name: 'rect',
      shape: 'rect',
      x: 0,
      y: 0,
      width: 50,
      height: 50,
      appearance: { fill: '#ff0000', stroke: '#000000', strokeWidth: 2, opacity: 0.5 },
      visible: true,
      locked: false,
    },
  ],
});
check(
  'v1 document migrates to v2 stack',
  legacy.version === 2 && legacy.nodes[0].appearance.items.length === 2,
);
check('migrated proxy fill', proxyPaint(legacy.nodes[0].appearance, 'fill').type === 'solid');

const gradientPaint = {
  type: 'gradient' as const,
  gradientType: 'linear' as const,
  angle: 0,
  aspectRatio: 1,
  stops: [
    { offset: 0, color: '#000000', opacity: 1 },
    { offset: 1, color: '#ffffff', opacity: 1 },
  ],
};
const mid = paintColorAt(
  gradientPaint,
  { x: 50, y: 25 },
  { x: 0, y: 0, width: 100, height: 50 },
  [],
);
check('linear gradient midpoint is grey', Math.abs(mid.r - 0.5) < 0.02);
const radial = paintColorAt(
  { ...gradientPaint, gradientType: 'radial' as const },
  { x: 50, y: 25 },
  { x: 0, y: 0, width: 100, height: 50 },
  [],
);
check('radial gradient centre is first stop', radial.r < 0.02);
const patternPaint = {
  type: 'pattern' as const,
  motif: 'checker' as const,
  foreground: '#ff0000',
  background: '#0000ff',
  scale: 20,
  rotation: 0,
  offsetX: 0,
  offsetY: 0,
};
const bounds = { x: 0, y: 0, width: 100, height: 100 };
check(
  'checker pattern alternates',
  paintColorAt(patternPaint, { x: 2, y: 2 }, bounds, []).r === 1 &&
    paintColorAt(patternPaint, { x: 12, y: 2 }, bounds, []).b === 1,
);

const globalDoc = normalizeDocument(structuredClone(legacy));
globalDoc.swatches = [{ id: 'g1', name: 'Brand', color: '#ff0000', kind: 'process', global: true }];
globalDoc.nodes[0].appearance = setProxyPaint(globalDoc.nodes[0].appearance, 'fill', {
  type: 'solid',
  color: '#ff0000',
  swatchId: 'g1',
  tint: 100,
});
globalDoc.swatches[0].color = '#00ff00';
check(
  'global swatch recolours artwork live',
  paintColorAt(
    proxyPaint(globalDoc.nodes[0].appearance, 'fill'),
    { x: 0, y: 0 },
    bounds,
    globalDoc.swatches,
  ).g === 1,
);
const tinted = paintColorAt(
  { type: 'solid', color: '#ff0000', swatchId: 'g1', tint: 50 },
  { x: 0, y: 0 },
  bounds,
  globalDoc.swatches,
);
check('tint mixes toward white', tinted.r > 0.4 && tinted.g > 0.9);

let stack = legacy.nodes[0].appearance;
stack = addAppearanceItem(stack, 'fill');
stack = addAppearanceItem(stack, 'stroke');
check(
  'multiple fills and strokes stack',
  stack.items.filter((i) => i.kind === 'fill').length === 2 &&
    stack.items.filter((i) => i.kind === 'stroke').length === 2,
);

const styled = applyGraphicStyle(legacy.nodes[0], BUILTIN_GRAPHIC_STYLES[3], 'replace');
check(
  'graphic style applies double stroke',
  styled.appearance.items.filter((i) => i.kind === 'stroke').length === 2,
);

check('used colours collected', usedColors(legacy).includes('#ff0000'));
const withSwatches = addUsedColorsToSwatches(legacy);
check(
  'add used colours to swatches',
  withSwatches.swatches.some((s) => s.color === '#ff0000'),
);
const pruned = deleteUnusedSwatches(withSwatches);
check(
  'delete unused swatches keeps used',
  pruned.swatches.every((s) => usedColors(legacy).includes(s.color.toLowerCase())),
);
check('recolor invert', usedColors(recolorDocument(legacy, 'invert')).includes('#00ffff'));
check(
  'recolor grayscale',
  usedColors(recolorDocument(legacy, 'grayscale')).every((c) => c.slice(1, 3) === c.slice(3, 5)),
);
check(
  'remap colours',
  usedColors(remapDocumentColors(legacy, { '#ff0000': '#123456' })).includes('#123456'),
);
check('harmony complementary', harmonyColors('#ff0000', 'complementary').length === 5);
check('hsb round trip', hsbToHex(hexToHsb('#1971c2')) === '#1971c2');
check('cmyk black', hexToCmyk('#000000').k === 100);
check('contrast black on white 21', Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 0.1);

const dashRuns = dashPolyline(
  [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ],
  false,
  [10, 10],
  0,
);
check('dash splits into runs', dashRuns.length === 5);
const strokeStyle = {
  weight: 4,
  cap: 'round' as const,
  join: 'round' as const,
  miterLimit: 4,
  dash: [],
  dashOffset: 0,
  align: 'center' as const,
  arrowStart: 'none' as const,
  arrowEnd: 'triangle' as const,
  arrowScale: 1,
};
const polys = strokePolygons(
  [
    { x: 0, y: 0 },
    { x: 50, y: 0 },
    { x: 50, y: 50 },
  ],
  false,
  strokeStyle,
);
check('stroke polygons include caps/joins/arrow', polys.length >= 5);
const inside = strokePolygons(
  [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ],
  true,
  { ...strokeStyle, align: 'inside' as const, arrowEnd: 'none' as const },
);
check(
  'inside-aligned stroke stays in bounds',
  inside.flat().every((p) => p.x >= -0.01 && p.x <= 10.01 && p.y >= -0.01 && p.y <= 10.01),
);

// SVG gradient/pattern/stack round-trip.
const fancy = createDocument('fancy');
fancy.nodes.push({
  kind: 'shape',
  id: newId(),
  name: 'box',
  shape: 'rect',
  x: 10,
  y: 10,
  width: 80,
  height: 60,
  appearance: {
    opacity: 1,
    items: [
      {
        ...strokeItem(solidPaint('#000000'), 3),
        stroke: { ...strokeStyle, dash: [6, 3], arrowEnd: 'none' as const },
      },
      fillItem(gradientPaint),
      fillItem(patternPaint),
    ],
  },
  visible: true,
  locked: false,
});
const fancySvg = exportSvg(fancy);
check('svg exports gradient def', fancySvg.includes('<linearGradient'));
check('svg exports pattern def', fancySvg.includes('<pattern'));
check('svg exports dash', fancySvg.includes('stroke-dasharray="6 3"'));
check('svg exports metadata', fancySvg.includes('data-dockflow='));
const fancyBack = importSvg(fancySvg);
check(
  'svg round-trip keeps gradient paint',
  fancyBack.nodes.some((n) => n.appearance.items.some((i) => i.paint.type === 'gradient')),
);
check(
  'svg round-trip keeps pattern paint',
  fancyBack.nodes.some((n) => n.appearance.items.some((i) => i.paint.type === 'pattern')),
);
check('svg round-trip keeps swatches', fancyBack.swatches.length === fancy.swatches.length);
if (failures) process.exit(1);
console.log('illustrator slice 2 smoke: all ok');
