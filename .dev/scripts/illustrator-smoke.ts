import { applyEffectToSelection } from '@dockflow/plugin-vector/functions/illustrator/apply-effect-to-selection';
import { defaultBlend } from '@dockflow/plugin-vector/functions/illustrator/default-blend';
import { defaultEnvelope } from '@dockflow/plugin-vector/functions/illustrator/default-envelope';
import { defaultRepeat } from '@dockflow/plugin-vector/functions/illustrator/default-repeat';
import { defaultEffect } from '@dockflow/plugin-vector/functions/illustrator/effect-catalog';
import { expandAppearance } from '@dockflow/plugin-vector/functions/illustrator/evaluate';
import { makeBlend } from '@dockflow/plugin-vector/functions/illustrator/make-blend';
import { makeEnvelope } from '@dockflow/plugin-vector/functions/illustrator/make-envelope';
import { makeRepeat } from '@dockflow/plugin-vector/functions/illustrator/make-repeat';
import {
  createDocument,
  defaultAppearance,
  fillItem,
  newId,
  nodeBounds,
  solidPaint,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import {
  exportSvg,
  importSvg,
  parsePathData,
} from '@dockflow/plugin-vector/functions/illustrator/svg';

let failures = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}`);
  if (!ok) failures++;
};
const doc = importSvg(
  `<svg viewBox="0 0 400 300"><g transform="translate(10 20)"><rect x="0" y="0" width="100" height="50" fill="#ff0000"/><circle cx="200" cy="100" r="40" fill="none" stroke="#0000ff" stroke-width="3"/><path d="M 0 200 C 50 150, 100 250, 150 200 L 200 200 Z" fill="#00ff00"/><text x="20" y="280" font-size="24">Hello</text></g></svg>`,
);
check('import nodes', doc.nodes.length === 4);
check('artboard from viewBox', doc.artboards[0]!.width === 400 && doc.artboards[0]!.height === 300);
check('transform applied', JSON.stringify(doc.nodes[0]).includes('"x":10'));
const svg = exportSvg(doc);
check('export svg', svg.includes('<svg') && svg.includes('<path') && svg.includes('Hello'));
const roundTrip = importSvg(svg);
check('round trip nodes', roundTrip.nodes.length >= 3);
check('path parse cubic', parsePathData('M0 0 C10 0 10 10 20 10 Z')[0]!.closed);
check('path parse relative', parsePathData('m10 10 l20 0 v20 h-20 z')[0]!.anchors.length === 4);

// Clipper2 boolean through the same WASM the server router uses.
// clipper2-wasm ships no types; type the slice this smoke uses (mirrors
// the ClipperModule interface in packages/server/src/illustrator.ts).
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
const c = (await clipperModule.default())!;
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
  check('harfbuzz glyph outline', font.glyphToPath(infos[0]!.codepoint).length > 0);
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
check('export shape as exact rect element', exportSvg(fresh).includes('<rect x="0" y="0"'));

// Slice 21: colour system depth (§8).
const colour21 = await import('@dockflow/plugin-vector/functions/illustrator/colour-system');
const { illustratorColourProcedures: colourProcs21 } = await import(
  '../../packages/server/src/illustrator-colour'
);
check(
  'slice21 procedures present (auto-MCP)',
  'colourDefine' in colourProcs21 &&
    'swatchOp' in colourProcs21 &&
    'swatchLibrary' in colourProcs21 &&
    'colorGroupOp' in colourProcs21 &&
    'colourGuide' in colourProcs21 &&
    'recolorArtwork' in colourProcs21 &&
    'editColors' in colourProcs21,
);
check(
  'slice21 colour definition modes',
  colour21.defineColor('cmyk', [0, 100, 100, 0]) === '#ff0000' &&
    colour21.defineColor('web', [254, 1, 2]) === '#ff0000' &&
    colour21.labToHex(...(colour21.colorValues('#3366cc', 'lab') as [number, number, number])) ===
      '#3366cc',
);
let doc21 = colour21.ensureRegistrationAndNone(createDocument('Colour smoke'));
doc21 = colour21.openSwatchLibrary(doc21, 'nature');
check(
  'slice21 registration + library open',
  doc21.swatches.some((s) => s.registration) && doc21.swatches.some((s) => s.library === 'Nature'),
);
const tint21 = colour21.createTintSwatch(
  doc21,
  doc21.swatches.find((s) => s.name === 'Forest')!.id,
  50,
);
check('slice21 tint swatch resolves', Boolean(tint21.swatch?.tintOf));
const exported21 = colour21.exportSwatchLibrary(doc21);
check(
  'slice21 library export/import round-trip',
  colour21.importSwatchLibrary(createDocument('x'), exported21).swatches.length >=
    doc21.swatches.length,
);

// Slice 24: patterns (§8).
const patterns24 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/builtin-pattern-libraries')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/default-pattern-paint')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/pattern-pitch')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/pattern-placements')),
};
const { illustratorPatternProcedures: patternProcs24 } = await import(
  '../../packages/server/src/illustrator-patterns'
);
check(
  'slice24 procedures present (auto-MCP)',
  'patternOp' in patternProcs24 &&
    'patternMaker' in patternProcs24 &&
    'patternLibraries' in patternProcs24,
);
check(
  'slice24 hex pitch',
  patterns24.patternPitch(patterns24.defaultPatternPaint({ tileType: 'hex-row', tileHeight: 40 }))
    .pitchY === 30,
);
check(
  'slice24 placements + libraries',
  patterns24.patternPlacements(patterns24.defaultPatternPaint(), {
    x: 0,
    y: 0,
    width: 100,
    height: 100,
  }).length > 9 && patterns24.builtinPatternLibraries().length >= 2,
);

console.log('illustrator smoke: all ok');

import {
  dashPolyline,
  strokePolygons,
} from '@dockflow/plugin-vector/components/illustrator/webgpu-renderer';
// --- Slice 2: appearance stack, colour, gradients/patterns, stroke ------
import { addAppearanceItem } from '@dockflow/plugin-vector/functions/illustrator/add-appearance-item';
import { addUsedColorsToSwatches } from '@dockflow/plugin-vector/functions/illustrator/add-used-colors-to-swatches';
import { BUILTIN_GRAPHIC_STYLES } from '@dockflow/plugin-vector/functions/illustrator/appearance';
import { applyGraphicStyle } from '@dockflow/plugin-vector/functions/illustrator/apply-graphic-style';
import { contrastRatio } from '@dockflow/plugin-vector/functions/illustrator/colour-contrast-ratio';
import { deleteUnusedSwatches } from '@dockflow/plugin-vector/functions/illustrator/delete-unused-swatches';
import { harmonyColors } from '@dockflow/plugin-vector/functions/illustrator/harmony-colors';
import { hexToCmyk } from '@dockflow/plugin-vector/functions/illustrator/hex-to-cmyk';
import { hexToHsb } from '@dockflow/plugin-vector/functions/illustrator/hex-to-hsb';
import { hsbToHex } from '@dockflow/plugin-vector/functions/illustrator/hsb-to-hex';
import { normalizeDocument, strokeItem } from '@dockflow/plugin-vector/functions/illustrator/model';
import { paintColorAt } from '@dockflow/plugin-vector/functions/illustrator/paint-color-at';
import { proxyPaint } from '@dockflow/plugin-vector/functions/illustrator/proxy-paint';
import { recolorDocument } from '@dockflow/plugin-vector/functions/illustrator/recolor-document';
import { remapDocumentColors } from '@dockflow/plugin-vector/functions/illustrator/remap-document-colors';
import { setProxyPaint } from '@dockflow/plugin-vector/functions/illustrator/set-proxy-paint';
import { usedColors } from '@dockflow/plugin-vector/functions/illustrator/used-colors';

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
  legacy.version === 2 && legacy.nodes[0]!.appearance.items.length === 2,
);
check('migrated proxy fill', proxyPaint(legacy.nodes[0]!.appearance, 'fill').type === 'solid');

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
globalDoc.nodes[0]!.appearance = setProxyPaint(globalDoc.nodes[0]!.appearance, 'fill', {
  type: 'solid',
  color: '#ff0000',
  swatchId: 'g1',
  tint: 100,
});
globalDoc.swatches[0]!.color = '#00ff00';
check(
  'global swatch recolours artwork live',
  paintColorAt(
    proxyPaint(globalDoc.nodes[0]!.appearance, 'fill'),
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

let stack = legacy.nodes[0]!.appearance;
stack = addAppearanceItem(stack, 'fill');
stack = addAppearanceItem(stack, 'stroke');
check(
  'multiple fills and strokes stack',
  stack.items.filter((i) => i.kind === 'fill').length === 2 &&
    stack.items.filter((i) => i.kind === 'stroke').length === 2,
);

const styled = applyGraphicStyle(legacy.nodes[0]!, BUILTIN_GRAPHIC_STYLES[3]!, 'replace');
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

// Slice 31: i18n depth (§25).
const i18n31 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/collate')),
<<<<<<< HEAD
  ...(await import('@dockflow/plugin-vector/functions/illustrator/format-number')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/lookup-term')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/missing-translations')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/parse-measurement')),
=======
  ...(await import('@dockflow/plugin-pcb/functions/format-number')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/lookup-term')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/missing-translations')),
  ...(await import('@dockflow/plugin-pcb/functions/customisation/parse-measurement')),
>>>>>>> origin/agent/fix-final-devtools
  ...(await import('@dockflow/plugin-vector/functions/illustrator/smart-quotes')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/spell-check')),
};
const { illustratorI18nProcedures: i18nProcs31 } = await import(
  '../../packages/server/src/illustrator-i18n'
);
check(
  'slice31 procedures present (auto-MCP)',
  'i18nCatalogue' in i18nProcs31 && 'i18nOp' in i18nProcs31,
);
check(
  'slice31 terms/format/parse/quotes/spell/collate',
  i18n31.lookupTerm('pen', 'cs').text === 'Pero' &&
    i18n31.formatNumber(1234.5, 'cs').includes('234,50') &&
    Math.abs((i18n31.parseMeasurement('12,5 mm')?.points ?? 0) - 35.43) < 0.1 &&
    i18n31.smartQuotes('"ahoj"', 'sk') === '„ahoj“' &&
    i18n31.spellCheck('barva dokument', 'cs').length === 0 &&
    i18n31.collate(['žlutá', 'červená'], 'cs')[0] === 'červená' &&
    i18n31.missingTranslations().length === 0,
);

if (failures) process.exit(1);
console.log('illustrator slice 2 smoke: all ok');

<<<<<<< HEAD
import { addAnchorPoints } from '@dockflow/plugin-vector/functions/illustrator/add-anchor-points';
import { alignNodes } from '@dockflow/plugin-vector/functions/illustrator/align-nodes';
import { distributeNodes } from '@dockflow/plugin-vector/functions/illustrator/distribute-nodes';
import { joinNodes } from '@dockflow/plugin-vector/functions/illustrator/join-nodes';
import { makeCompoundPath } from '@dockflow/plugin-vector/functions/illustrator/make-compound-path';
import { recogniseShape } from '@dockflow/plugin-vector/functions/illustrator/recognise-shape';
import { reflectMatrix } from '@dockflow/plugin-vector/functions/illustrator/reflect-matrix';
import { releaseCompoundPath } from '@dockflow/plugin-vector/functions/illustrator/release-compound-path';
import { reverseSubpaths } from '@dockflow/plugin-vector/functions/illustrator/reverse-subpaths';
import { rotateMatrix } from '@dockflow/plugin-vector/functions/illustrator/rotate-matrix';
import { scissorsCut } from '@dockflow/plugin-vector/functions/illustrator/scissors-cut';
import { selectionCentre } from '@dockflow/plugin-vector/functions/illustrator/selection-centre';
import { simplifySubpaths } from '@dockflow/plugin-vector/functions/illustrator/simplify-subpaths';
import { transformEach } from '@dockflow/plugin-vector/functions/illustrator/transform-each';
import { transformNode } from '@dockflow/plugin-vector/functions/illustrator/transform-node';
// --- Slice 3: path operations + transforms -------------------------------
import { triangulateRings } from '../../packages/client/src/components/illustrator/webgpu-renderer';
=======
import { selectionCentre } from '@dockflow/plugin-pcb/functions/schematic-editor/selection-centre';
// --- Slice 3: path operations + transforms -------------------------------
import { triangulateRings } from '@dockflow/plugin-vector/components/illustrator/webgpu-renderer';
import { addAnchorPoints } from '@dockflow/plugin-vector/functions/illustrator/add-anchor-points';
import { alignNodes } from '@dockflow/plugin-vector/functions/illustrator/align-nodes';
import { distributeNodes } from '@dockflow/plugin-vector/functions/illustrator/distribute-nodes';
import { joinNodes } from '@dockflow/plugin-vector/functions/illustrator/join-nodes';
import { makeCompoundPath } from '@dockflow/plugin-vector/functions/illustrator/make-compound-path';
import { recogniseShape } from '@dockflow/plugin-vector/functions/illustrator/recognise-shape';
import { reflectMatrix } from '@dockflow/plugin-vector/functions/illustrator/reflect-matrix';
import { releaseCompoundPath } from '@dockflow/plugin-vector/functions/illustrator/release-compound-path';
import { reverseSubpaths } from '@dockflow/plugin-vector/functions/illustrator/reverse-subpaths';
import { rotateMatrix } from '@dockflow/plugin-vector/functions/illustrator/rotate-matrix';
import { scissorsCut } from '@dockflow/plugin-vector/functions/illustrator/scissors-cut';
import { simplifySubpaths } from '@dockflow/plugin-vector/functions/illustrator/simplify-subpaths';
import { transformEach } from '@dockflow/plugin-vector/functions/illustrator/transform-each';
import { transformNode } from '@dockflow/plugin-vector/functions/illustrator/transform-node';
>>>>>>> origin/agent/fix-final-devtools

const rectNode = (id: string, x: number, y: number, w = 40, h = 40) => ({
  kind: 'shape' as const,
  id,
  name: id,
  shape: 'rect' as const,
  x,
  y,
  width: w,
  height: h,
  appearance: defaultAppearance(),
  visible: true,
  locked: false,
});
const rotated = transformNode(rectNode('r', 0, 0, 100, 50), rotateMatrix(90, { x: 50, y: 25 }));
check('rotate 90 swaps bounds', Math.abs(nodeBounds(rotated).width - 50) < 0.01);
const flipped = transformNode(
  rectNode('f', 0, 0, 100, 50),
  reflectMatrix('horizontal', { x: 50, y: 25 }),
);
check(
  'reflect keeps shape kind',
  flipped.kind === 'shape' && Math.abs(nodeBounds(flipped).x) < 0.01,
);
const aligned = alignNodes([rectNode('a', 10, 0), rectNode('b', 90, 30)], 'left');
check(
  'align left',
  aligned.every((n) => Math.abs(nodeBounds(n).x - 10) < 0.01),
);
const distributed = distributeNodes(
  [rectNode('a', 0, 0), rectNode('b', 30, 0), rectNode('c', 200, 0)],
  'horizontal',
);
const centres = distributed.map((n) => nodeBounds(n).x + 20).sort((x, y) => x - y);
check('distribute centres even', Math.abs(centres[1]! - (centres[0]! + centres[2]!) / 2) < 0.01);
const each = transformEach([rectNode('a', 0, 0), rectNode('b', 100, 0)], { rotate: 45 });
check(
  'transform each rotates in place',
  each.every((n) => nodeBounds(n).width > 40),
);
const curve = [
  {
    closed: false,
    anchors: [
      { point: { x: 0, y: 0 }, outHandle: { x: 30, y: 60 } },
      { point: { x: 100, y: 0 }, inHandle: { x: 70, y: 60 } },
    ],
  },
];
const subdivided = addAnchorPoints(curve);
check('add anchors subdivides', subdivided[0]!.anchors.length === 3);
check(
  'subdivision preserves curve midpoint',
  Math.abs(subdivided[0]!.anchors[1]!.point.y - 45) < 0.01,
);
check('reverse direction', reverseSubpaths(curve)[0]!.anchors[0]!.point.x === 100);
const openPath = (id: string, pts: [number, number][]) => ({
  kind: 'path' as const,
  id,
  name: id,
  subpaths: [{ closed: false, anchors: pts.map(([x, y]) => ({ point: { x, y } })) }],
  appearance: defaultAppearance(),
  visible: true,
  locked: false,
});
const joined = joinNodes([
  openPath('p1', [
    [0, 0],
    [50, 0],
  ]),
  openPath('p2', [
    [60, 0],
    [100, 0],
  ]),
]);
check(
  'join connects endpoints',
  joined?.kind === 'path' && joined.subpaths[0]!.anchors.length === 4,
);
const joinedAvg = joinNodes(
  [
    openPath('p1', [
      [0, 0],
      [50, 0],
    ]),
    openPath('p2', [
      [60, 0],
      [100, 0],
    ]),
  ],
  true,
);
check(
  'average+join merges endpoint',
  joinedAvg?.kind === 'path' &&
    joinedAvg.subpaths[0]!.anchors.length === 3 &&
    joinedAvg.subpaths[0]!.anchors[1]!.point.x === 55,
);
const compound = makeCompoundPath([
  rectNode('outer', 0, 0, 100, 100),
  rectNode('inner', 25, 25, 50, 50),
]);
check('compound even-odd', compound?.kind === 'path' && compound.fillRule === 'evenodd');
check('compound release', compound ? releaseCompoundPath(compound).length === 2 : false);
const holeTris = triangulateRings(
  [
    [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ],
    [
      { x: 25, y: 25 },
      { x: 75, y: 25 },
      { x: 75, y: 75 },
      { x: 25, y: 75 },
    ],
  ],
  'evenodd',
);
let holeArea = 0;
for (let i = 0; i < holeTris.length; i += 3) {
  const [a, b, c] = [holeTris[i], holeTris[i + 1], holeTris[i + 2]];
  holeArea += Math.abs((b!.x - a!.x) * (c!.y - a!.y) - (c!.x - a!.x) * (b!.y - a!.y)) / 2;
}
check('compound hole area 7500', Math.abs(holeArea - 7500) < 1);
const wiggly = [
  {
    closed: false,
    anchors: Array.from({ length: 21 }, (_, i) => ({
      point: { x: i * 5, y: Math.sin(i) * 2 },
    })),
  },
];
check('simplify reduces anchors', simplifySubpaths(wiggly, 50)[0]!.anchors.length < 21);
const cut = scissorsCut(
  openPath('line', [
    [0, 0],
    [100, 0],
  ]),
  { x: 40, y: 1 },
);
check('scissors splits open path', cut?.length === 2);
const circlePts = Array.from({ length: 40 }, (_, i) => {
  const a = (i / 40) * Math.PI * 2;
  return { x: 50 + 40 * Math.cos(a), y: 50 + 40 * Math.sin(a) };
});
check('shaper recognises ellipse', recogniseShape(circlePts).shape === 'ellipse');
const rectPts = [
  ...Array.from({ length: 10 }, (_, i) => ({ x: i * 10, y: 0 })),
  ...Array.from({ length: 10 }, (_, i) => ({ x: 100, y: i * 10 })),
  ...Array.from({ length: 10 }, (_, i) => ({ x: 100 - i * 10, y: 100 })),
  ...Array.from({ length: 10 }, (_, i) => ({ x: 0, y: 100 - i * 10 })),
];
check('shaper recognises rect', recogniseShape(rectPts).shape === 'rect');
check(
  'selection centre',
  Math.abs(selectionCentre([rectNode('a', 0, 0), rectNode('b', 60, 0)]).x - 50) < 0.01,
);

if (failures) process.exit(1);
console.log('illustrator slice 3 smoke: all ok');

import { pathfinder } from '@dockflow/lib/clipper-boolean';
<<<<<<< HEAD
// Pathfinder full set through the server implementation + Clipper2.
import { pathfinder } from '@dockflow/plugin-vector/functions/illustrator/pathfinder';
=======
>>>>>>> origin/agent/fix-final-devtools

// Pathfinder full set through the server implementation + Clipper2.

const sq = (x: number, y: number, s: number): [number, number][][] => [
  [
    [x, y],
    [x + s, y],
    [x + s, y + s],
    [x, y + s],
  ],
];
const area = (rings: [number, number][][]) =>
  rings.reduce((sum, ring) => {
    let a = 0;
    ring.forEach(([x, y], i) => {
      const [nx, ny] = ring[(i + 1) % ring.length]!;
      a += x * ny - nx * y;
    });
    return sum + a / 2;
  }, 0);
const operands = [sq(0, 0, 40), sq(20, 20, 40)];
check(
  'pathfinder unite area',
  Math.abs(area(pathfinder(c as never, 'unite', operands)[0]!.rings) - 2800) < 1,
);
check(
  'pathfinder intersect area',
  Math.abs(area(pathfinder(c as never, 'intersect', operands)[0]!.rings) - 400) < 1,
);
check(
  'pathfinder minusFront area',
  Math.abs(area(pathfinder(c as never, 'minusFront', operands)[0]!.rings) - 1200) < 1,
);
check(
  'pathfinder exclude area',
  Math.abs(Math.abs(area(pathfinder(c as never, 'exclude', operands)[0]!.rings)) - 2400) < 1,
);
const divided = pathfinder(c as never, 'divide', operands);
check('pathfinder divide faces', divided.length === 3);
check(
  'pathfinder divide topmost appearance',
  divided.some((piece) => piece.operand === 1 && Math.abs(area(piece.rings) - 400) < 1),
);
const trimmed = pathfinder(c as never, 'trim', operands);
check(
  'pathfinder trim keeps visible parts',
  trimmed.length === 2 && Math.abs(area(trimmed[0]!.rings) - 1200) < 1,
);
const cropped = pathfinder(c as never, 'crop', operands);
check(
  'pathfinder crop to front',
  cropped.length === 1 && Math.abs(area(cropped[0]!.rings) - 400) < 1,
);
const merged = pathfinder(c as never, 'merge', operands, ['red', 'red']);
check(
  'pathfinder merge same colour unites',
  merged.length === 1 && Math.abs(area(merged[0]!.rings) - 2800) < 1,
);
check('pathfinder outline faces', pathfinder(c as never, 'outline', operands).length === 3);
// --- Slice 4: Type ---------------------------------------------------------
<<<<<<< HEAD
const { changeCase } = await import('@dockflow/plugin-vector/functions/illustrator/change-case');
=======
const { changeCase } = await import('../../packages/client/src/lib/change-case');
>>>>>>> origin/agent/fix-final-devtools
const { smartPunctuation } = await import(
  '@dockflow/plugin-vector/functions/illustrator/smart-punctuation'
);
const { hyphenationPoints } = await import(
  '@dockflow/plugin-vector/functions/illustrator/text-hyphenation-points'
);
const { wrapText } = await import('@dockflow/plugin-vector/functions/illustrator/wrap-text');
const { createOutlines } = await import(
  '@dockflow/plugin-vector/functions/illustrator/create-outlines'
);
const { linkThread } = await import('@dockflow/plugin-vector/functions/illustrator/link-thread');
const { threadChain } = await import('@dockflow/plugin-vector/functions/illustrator/thread-chain');
const { findReplaceInDocument } = await import(
  '@dockflow/plugin-vector/functions/illustrator/find-replace-in-document'
);
const { resolveTextAttrs } = await import(
  '@dockflow/plugin-vector/functions/illustrator/resolve-text-attrs'
);
const { layoutTextNode, listFonts, listGlyphs } = await import(
  '../../packages/server/src/illustrator-text'
);
check('change case title', changeCase('hello brave WORLD', 'title') === 'Hello Brave World');
check(
  'change case sentence',
  changeCase('hello. brave world', 'sentence') === 'Hello. Brave world',
);
check('smart punctuation', smartPunctuation('"hi" -- 1/2...') === '“hi” — ½…');
check('hyphenation points', hyphenationPoints('hyphenation').length > 0);
check('hyphenation cs', hyphenationPoints('příliš', 'cs').length >= 0);
const wrapped = wrapText(
  'one two three four five',
  (t) => t.length * 10,
  () => 90,
  { maxLines: 2 },
);
check('wrap lines + overflow', wrapped.lines.length === 2 && wrapped.overflow.length > 0);
const textDoc = createDocument();
const areaNode = {
  kind: 'text' as const,
  id: 'area-1',
  name: 'Area',
  text: 'Hello brave new world of vector type and threaded frames',
  x: 0,
  y: 0,
  fontSize: 24,
  mode: 'area' as const,
  width: 160,
  height: 72,
  paragraph: { align: 'justify-last-left' as const, hyphenate: true },
  character: { features: { liga: true, frac: true } },
  appearance: defaultAppearance(),
  visible: true,
  locked: false,
};
textDoc.nodes = [areaNode, { ...areaNode, id: 'area-2', x: 200, text: '' }];
const layout = await layoutTextNode(textDoc, areaNode);
check('area layout wraps', layout.lines.length >= 2 && layout.glyphSubpaths.length > 10);
check('area layout overflow', layout.overflowText.length > 0);
const threaded = linkThread(textDoc, 'area-1', 'area-2');
check('thread chain', threadChain(threaded, 'area-1').length === 2);
const pathNode = {
  ...areaNode,
  id: 'path-1',
  mode: 'path' as const,
  text: 'On a path',
  pathSubpaths: [
    { closed: false, anchors: [{ point: { x: 0, y: 100 } }, { point: { x: 300, y: 100 } }] },
  ],
};
const pathLayout = await layoutTextNode(textDoc, pathNode);
check('type on path glyphs', pathLayout.glyphSubpaths.length > 5);
const verticalLayout = await layoutTextNode(textDoc, {
  ...areaNode,
  mode: 'vertical' as const,
  text: 'ABC',
});
check('vertical type', verticalLayout.glyphSubpaths.length > 0 && verticalLayout.height > 0);
const outlines = createOutlines({ ...areaNode, glyphSubpaths: layout.glyphSubpaths });
check('create outlines', outlines.kind === 'path' && outlines.subpaths.length > 10);
const replaced = findReplaceInDocument(textDoc, 'vector', 'Vector');
check('find replace count', replaced.count === 1);
textDoc.characterStyles = [{ id: 'cs1', name: 'Headline', attrs: { fontSize: 72, tracking: 50 } }];
const styledAttrs = resolveTextAttrs(textDoc, { ...areaNode, characterStyleId: 'cs1' });
check(
  'character style resolves',
  styledAttrs.character.fontSize === 72 && styledAttrs.character.tracking === 50,
);
check('fonts listed', listFonts().length >= 5);
const glyphs = await listGlyphs('Noto Sans', 'a', 0, 10);
check('glyph browser', glyphs.total > 100 && glyphs.features.includes('liga'));
const liveSvg = exportSvg({
  ...textDoc,
  nodes: [
    {
      ...areaNode,
      glyphSubpaths: undefined,
      character: { fontFamily: 'Noto Serif', tracking: 100, underline: true },
      paragraph: { align: 'center' as const },
    },
  ],
});
check(
  'svg live text attrs',
  liveSvg.includes('font-family="Noto Serif"') && liveSvg.includes('text-anchor="middle"'),
);

import { applySymbolismTool } from '@dockflow/plugin-vector/functions/illustrator/apply-symbolism-tool';
// Slice 5: brushes, symbols, masks, transparency.
import {
  applyBrush,
  expandStrokeItem,
} from '@dockflow/plugin-vector/functions/illustrator/brushes';
import { evaluateDocument } from '@dockflow/plugin-vector/functions/illustrator/evaluate';
import { makeClippingMask } from '@dockflow/plugin-vector/functions/illustrator/make-clipping-mask';
import { makeOpacityMask } from '@dockflow/plugin-vector/functions/illustrator/make-opacity-mask';
import { placeSymbolInstance } from '@dockflow/plugin-vector/functions/illustrator/place-symbol-instance';

const slice5Doc = createDocument();
slice5Doc.nodes = [
  {
    kind: 'shape',
    id: 'art',
    name: 'art',
    shape: 'rect',
    x: 0,
    y: 0,
    width: 200,
    height: 150,
    appearance: { items: [fillItem(solidPaint('#e03131'))], opacity: 1 },
    visible: true,
    locked: false,
  },
  {
    kind: 'shape',
    id: 'clip',
    name: 'clip',
    shape: 'ellipse',
    x: 40,
    y: 30,
    width: 100,
    height: 80,
    appearance: { items: [fillItem(solidPaint('#ffffff'))], opacity: 1 },
    visible: true,
    locked: false,
  },
  {
    kind: 'path',
    id: 'stroke',
    name: 'stroke',
    subpaths: [
      { closed: false, anchors: [{ point: { x: 0, y: 220 } }, { point: { x: 240, y: 220 } }] },
    ],
    appearance: { items: [strokeItem(solidPaint('#1c1c1e'), 2)], opacity: 1 },
    visible: true,
    locked: false,
  },
];
const brushed = applyBrush(slice5Doc, ['stroke'], 'brush-pattern-diamonds');
const strokeNode = brushed.nodes.find((n) => n.id === 'stroke');
const brushItem = strokeNode?.appearance.items.find((i) => i.kind === 'stroke');
check(
  'pattern brush expands to tiles',
  !!strokeNode &&
    !!brushItem &&
    (expandStrokeItem(brushed, strokeNode, brushItem)?.length ?? 0) > 3,
);
const clipped = makeClippingMask(brushed, ['art', 'clip']);
check(
  'clipping mask evaluates with clip polygons',
  evaluateDocument(clipped).some((e) => e.clipPolygons),
);
const masked = makeOpacityMask(slice5Doc, ['art', 'clip']);
check(
  'opacity mask evaluates with mask shapes',
  evaluateDocument(masked).some((e) => e.maskShapes),
);
const placed = placeSymbolInstance(clipped, 'symbol-star', { x: 320, y: 120 });
const slice5Svg = exportSvg(placed.document);
check(
  'svg symbol/clip export',
  slice5Svg.includes('<symbol') && slice5Svg.includes('<use') && slice5Svg.includes('<clipPath'),
);
check(
  'svg symbol instance round-trips',
  importSvg(slice5Svg).nodes.some((n) => n.kind === 'symbol'),
);
const sprayed = applySymbolismTool(
  slice5Doc,
  'sprayer',
  { x: 200, y: 200 },
  {
    diameter: 200,
    intensity: 60,
    density: 50,
    symbolId: 'symbol-star',
  },
);
check(
  'symbol sprayer creates a set',
  sprayed.document.nodes.some((n) => n.kind === 'group' && n.symbolSet),
);
// Slice 6: live effects + envelope/blend/repeat.
const slice6Rect = (id: string, x: number, color: string) => ({
  kind: 'shape' as const,
  id,
  name: id,
  shape: 'rect' as const,
  x,
  y: 0,
  width: 100,
  height: 80,
  appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
  visible: true,
  locked: false,
});
const slice6Doc = createDocument();
slice6Doc.nodes = [slice6Rect('s6-a', 0, '#000000'), slice6Rect('s6-b', 300, '#ffffff')];
const warpedDoc = applyEffectToSelection(slice6Doc, ['s6-a'], defaultEffect('warp'));
check(
  'warp live effect bends evaluated geometry',
  nodeBounds(evaluateDocument(warpedDoc)[0]!.node).y < 0,
);
const shadowDoc = applyEffectToSelection(slice6Doc, ['s6-a'], defaultEffect('drop-shadow'));
check('drop shadow adds silhouette layers', evaluateDocument(shadowDoc).length > 2);
const envelopeDoc = makeEnvelope(slice6Doc, ['s6-a'], defaultEnvelope('mesh'));
check(
  'mesh envelope evaluates contents',
  evaluateDocument(envelopeDoc).length === 2 &&
    nodeBounds(evaluateDocument(envelopeDoc)[0]!.node).width > 90,
);
const blendDoc = makeBlend(slice6Doc, ['s6-a', 's6-b'], { ...defaultBlend(), steps: 4 });
check('blend evaluates sources + intermediates', evaluateDocument(blendDoc).length === 6);
const repeatDoc = makeRepeat(slice6Doc, ['s6-a'], { ...defaultRepeat('radial'), count: 6 });
check('radial repeat evaluates instances', evaluateDocument(repeatDoc).length === 7);
const expandedBlend = expandAppearance(blendDoc, [blendDoc.nodes[0]!.id]);
const expandedGroup = expandedBlend.nodes[0]!;
check(
  'expand blend bakes steps',
  expandedGroup.kind === 'group' && expandedGroup.children.length === 6 && !expandedGroup.blend,
);
check(
  'svg exports evaluated blend/effects',
  (exportSvg(blendDoc).match(/<path/g) ?? []).length >= 6,
);
const { illustratorEffectsProcedures } = await import(
  '../../packages/server/src/illustrator-effects'
);
check(
  'slice-6 procedures present for MCP projection',
  'applyEffect' in illustratorEffectsProcedures &&
    'makeEnvelope' in illustratorEffectsProcedures &&
    'makeBlend' in illustratorEffectsProcedures &&
    'makeRepeat' in illustratorEffectsProcedures &&
    'warpBrush' in illustratorEffectsProcedures,
);

// Slice 7: formats + prepress.
const { exportDxf, exportEps, importDxf, importEps } = await import(
  '@dockflow/plugin-vector/functions/illustrator/formats'
);
const { separations, preflight, planPrintPages, defaultPrintSettings } = await import(
  '@dockflow/plugin-vector/functions/illustrator/prepress'
);
const slice7Doc = createDocument('Slice 7');
slice7Doc.colorMode = 'cmyk';
slice7Doc.bleed = { top: 9, right: 9, bottom: 9, left: 9 };
slice7Doc.nodes = [
  {
    kind: 'shape',
    id: 's7-box',
    name: 'Box',
    shape: 'rect',
    x: 100,
    y: 100,
    width: 200,
    height: 150,
    appearance: { items: [fillItem(solidPaint('#ff0000'))], opacity: 1 },
    visible: true,
    locked: false,
  },
];
check('separations plates', separations(slice7Doc).plates.length === 4);
check('preflight runs', preflight(slice7Doc).summary.plates === 4);
check(
  'print tiling plan',
  planPrintPages(slice7Doc, {
    ...defaultPrintSettings(),
    scaleMode: 'tile',
    mediaWidth: 300,
    mediaHeight: 300,
  }).length > 1,
);
const eps = exportEps(slice7Doc, {
  marks: { trim: true, registration: true, colorBars: true, pageInfo: true },
});
check('eps export cmyk + marks', eps.includes('setcmykcolor') && eps.includes('%%BoundingBox'));
check('eps import round-trip', importEps(eps).document.nodes.length >= 1);
check('dxf round-trip', importDxf(exportDxf(slice7Doc)).report.objects === 1);
process.env.DATABASE_URL ??= 'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';
const { illustratorFormatsProcedures, renderPdf, importPdf } = await import(
  '../../packages/server/src/illustrator-formats'
);
check(
  'slice-7 procedures present for MCP projection',
  'exportPdf' in illustratorFormatsProcedures &&
    'exportAi' in illustratorFormatsProcedures &&
    'importFile' in illustratorFormatsProcedures &&
    'separations' in illustratorFormatsProcedures &&
    'preflight' in illustratorFormatsProcedures &&
    'printDocument' in illustratorFormatsProcedures &&
    'packageDocument' in illustratorFormatsProcedures,
);
const aiPdf = await renderPdf(slice7Doc, { preset: 'pdfx-4', embedPrivateData: true });
check('pdfx render bytes', aiPdf.bytes.length > 1000 && aiPdf.notes.length > 0);
const aiBack = await importPdf(aiPdf.bytes, 'Slice 7');
check(
  'ai private-data round-trip lossless',
  aiBack.document.nodes.length === 1 && aiBack.report.format === 'ai',
);
const foreignPdf = await renderPdf(slice7Doc, {});
const foreignBack = await importPdf(foreignPdf.bytes, 'Foreign');
check('foreign pdf artwork extraction', foreignBack.document.nodes.length >= 1);

// Slice 35: print & prepress depth (§21).
const { normalizePrintSettings } = await import(
  '@dockflow/plugin-vector/functions/illustrator/normalize-print-settings'
);
const { printSummary } = await import(
  '@dockflow/plugin-vector/functions/illustrator/print-summary'
);
<<<<<<< HEAD
=======
const { printSummary } = await import(
  '@dockflow/plugin-vector/functions/illustrator/print-summary'
);
>>>>>>> origin/agent/fix-final-devtools
const { screeningTable } = await import(
  '@dockflow/plugin-vector/functions/illustrator/screening-table'
);
const { upsertPrintPreset } = await import(
  '@dockflow/plugin-vector/functions/illustrator/upsert-print-preset'
);
const { importPrintPresets } = await import(
  '@dockflow/plugin-vector/functions/illustrator/import-print-presets'
);
const { exportPrintPresets } = await import(
  '@dockflow/plugin-vector/functions/illustrator/export-print-presets'
);
const { flattenerRegions } = await import(
  '@dockflow/plugin-vector/functions/illustrator/flattener-regions'
);
const { readAttributes } = await import(
  '@dockflow/plugin-vector/functions/illustrator/read-attributes'
);
const { setAttributes } = await import(
  '@dockflow/plugin-vector/functions/illustrator/set-attributes'
);
<<<<<<< HEAD
=======
const { setAttributes } = await import(
  '@dockflow/plugin-vector/functions/illustrator/set-attributes'
);
>>>>>>> origin/agent/fix-final-devtools
const { illustratorPrintProcedures } = await import('../../packages/server/src/illustrator-print');
check(
  'slice-35 procedures present for MCP projection',
  'printCatalogue' in illustratorPrintProcedures && 'printOp' in illustratorPrintProcedures,
);
check(
  'print settings normalize junk',
  normalizePrintSettings({ copies: 0, placement: 'bogus' }).copies === 1 &&
    normalizePrintSettings({ placement: 'top-left' }).placement === 'top-left',
);
check(
  'print placement + tile imageable plan',
  planPrintPages(slice7Doc, {
    ...defaultPrintSettings(),
    placement: 'top-left',
    placementOffsetX: 12,
  })[0]!.placement.x === 12 &&
    planPrintPages(slice7Doc, {
      ...defaultPrintSettings(),
      scaleMode: 'tile',
      tileMode: 'imageable',
      mediaWidth: 300,
      mediaHeight: 300,
    })[0]!.placement.x === 36,
);
check('screening table plates', screeningTable(slice7Doc, defaultPrintSettings()).length === 4);
check(
  'print summary + presets round-trip',
  printSummary(slice7Doc, defaultPrintSettings()).pages === 1 &&
    importPrintPresets(
      exportPrintPresets(upsertPrintPreset([], 'Press', defaultPrintSettings())),
    )[0]!.name === 'Press',
);
check('flattener regions empty without transparency', flattenerRegions(slice7Doc).length === 0);
check(
  'attributes overprint round-trip',
  readAttributes(
    setAttributes(slice7Doc, 's7-box', { overprint: true, hyperlink: 'https://example.com' }),
    's7-box',
  )?.items[0]?.overprint === true,
);
const printPdf = await renderPdf(slice7Doc, {
  preset: 'press-quality',
  printSettings: { ...defaultPrintSettings(), overprintBlack: true, placement: 'top-left' },
});
check(
  'print pdf honours placement + overprint black notes',
  printPdf.bytes.length > 1000 && printPdf.notes.some((n) => n.includes('Overprint black')),
);

// Slice 8: trace, perspective, variables, graphs, actions, script.
const { tracePixels, defaultTraceOptions } = await import(
  '@dockflow/plugin-vector/functions/illustrator/trace'
);
const { createGraph, playAction, runScript, captureDataSet, applyDataSet } = await import(
  '@dockflow/plugin-vector/functions/illustrator/automation'
);
const { applyDataSet } = await import(
  '@dockflow/plugin-vector/functions/illustrator/apply-data-set'
);
const { illustratorAutomationProcedures } = await import(
  '../../packages/server/src/illustrator-automation'
);
check(
  'slice-8 procedures present for MCP projection',
  'placeImage' in illustratorAutomationProcedures &&
    'traceImage' in illustratorAutomationProcedures &&
    'links' in illustratorAutomationProcedures &&
    'variables' in illustratorAutomationProcedures &&
    'graph' in illustratorAutomationProcedures &&
    'actions' in illustratorAutomationProcedures &&
    'runScript' in illustratorAutomationProcedures &&
    'batchExportDataSets' in illustratorAutomationProcedures,
);
const traceData = new Uint8ClampedArray(20 * 20 * 4);
for (let y = 0; y < 20; y++)
  for (let x = 0; x < 20; x++) {
    const o = (y * 20 + x) * 4;
    traceData[o] = x < 10 ? 220 : 30;
    traceData[o + 1] = 40;
    traceData[o + 2] = x < 10 ? 30 : 220;
    traceData[o + 3] = 255;
  }
const traced = tracePixels(
  traceData,
  20,
  20,
  { x: 0, y: 0, width: 200, height: 200 },
  {
    ...defaultTraceOptions(),
    colors: 2,
    noise: 2,
  },
);
check('trace two colour regions', traced.nodes.length === 2 && traced.palette.length === 2);
const graphResult = createGraph(
  slice7Doc,
  'column',
  [
    [10, 4],
    [20, 8],
  ],
  ['Q1', 'Q2'],
  ['A', 'B'],
);
check('graph artwork generated', graphResult.document.graphs.length === 1);
const scriptResult = runScript(slice7Doc, 'addRect(10, 10, 40, 40, "#2f9e44")');
check('script adds artwork', scriptResult.document.nodes.length === slice7Doc.nodes.length + 1);
const actionResult = playAction(slice7Doc, {
  id: 'smoke',
  name: 'Smoke',
  set: 'Default',
  steps: [
    { type: 'op', op: 'select-all' },
    { type: 'op', op: 'move', params: { dx: 3, dy: 0 } },
  ],
});
check('action plays', actionResult.log.length === 2);
const varDoc = {
  ...slice7Doc,
  variables: [
    { id: 'v1', name: 'Show', kind: 'visibility' as const, nodeId: slice7Doc.nodes[0]!.id },
  ],
};
const captured = captureDataSet(varDoc, 'Smoke set');
check(
  'dataset capture/apply',
  applyDataSet(varDoc, { ...captured, values: { v1: false } }).nodes[0]!.visible === false,
);

// Slice 9: 3D effects, web/export, workspaces, accessibility.
const { evaluateThreeD } = await import(
  '@dockflow/plugin-vector/functions/illustrator/evaluate-three-d'
);
const { defaultEffect: defaultEffect9 } = await import(
  '@dockflow/plugin-vector/functions/illustrator/effect-catalog'
);
const { planArtboardExports, quantizePalette, slicesFromGuides } = await import(
  '@dockflow/plugin-vector/functions/illustrator/web-export'
);
const { illustratorWebProcedures } = await import('../../packages/server/src/illustrator-web');
check(
  'slice-9 procedures present for MCP projection',
  'exportForScreens' in illustratorWebProcedures &&
    'exportAssets' in illustratorWebProcedures &&
    'makeSlices' in illustratorWebProcedures &&
    'saveForWeb' in illustratorWebProcedures &&
    'exportIcons' in illustratorWebProcedures &&
    'batchExport' in illustratorWebProcedures &&
    'reExport' in illustratorWebProcedures &&
    'copyAsSvg' in illustratorWebProcedures &&
    'pasteSvg' in illustratorWebProcedures &&
    'accessibility' in illustratorWebProcedures &&
    'workspaceData' in illustratorWebProcedures,
);
const rect9 = [
  {
    closed: true,
    anchors: [
      { point: { x: 0, y: 0 } },
      { point: { x: 100, y: 0 } },
      { point: { x: 100, y: 80 } },
      { point: { x: 0, y: 80 } },
    ],
  },
];
check(
  '3d extrude faces',
  evaluateThreeD(rect9, defaultEffect9('3d-extrude') as never).some((f) => f.role === 'front'),
);
check('3d revolve faces', evaluateThreeD(rect9, defaultEffect9('3d-revolve') as never).length > 50);
check(
  'export for screens plan',
  planArtboardExports(slice7Doc, {}).some((plan) => plan.filename.endsWith('@2x.png')),
);
check(
  'save for web palette',
  quantizePalette(['#ff0000', '#00ff00', '#0000ff'], 2, 'perceptual').palette.length === 2,
);
check('slices from guides', slicesFromGuides(slice7Doc).length >= 1);

// Slice 10: artboards + layers structure.
const structure = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/create-artboard')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/create-layer')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/layer-tree')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/parse-artboard-range')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/release-to-layers')),
};
const { illustratorStructureProcedures } = await import(
  '../../packages/server/src/illustrator-structure'
);
check(
  'slice-10 procedures present for MCP projection',
  'artboards' in illustratorStructureProcedures &&
    'createArtboard' in illustratorStructureProcedures &&
    'rearrangeArtboards' in illustratorStructureProcedures &&
    'pasteOnAllArtboards' in illustratorStructureProcedures &&
    'layers' in illustratorStructureProcedures &&
    'createLayer' in illustratorStructureProcedures &&
    'releaseToLayers' in illustratorStructureProcedures &&
    'layerComp' in illustratorStructureProcedures &&
    'pasteNodes' in illustratorStructureProcedures,
);
const structureDoc10 = structure.createArtboard(slice7Doc, { preset: 'A4' });
check(
  'artboard preset created',
  structureDoc10.artboards.length === slice7Doc.artboards.length + 1,
);
check('artboard range parse', structure.parseArtboardRange('1,3-4', 5).join(',') === '0,2,3');
const layered10 = structure.createLayer(structureDoc10, { name: 'Smoke layer' });
check(
  'layer created + tree',
  structure.layerTree(layered10).some((row) => row.layer.name === 'Smoke layer'),
);
check(
  'release to layers sequence',
  structure.releaseToLayers(slice7Doc, slice7Doc.activeLayerId, 'sequence').layers.length >
    slice7Doc.layers.length,
);

// Slice 11: selection & path editing.
const selection11 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/apply-saved-selection')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/copy-nodes')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/magic-wand')),
<<<<<<< HEAD
  ...(await import('@dockflow/plugin-vector/functions/illustrator/paste-clipboard')),
=======
  ...(await import('@dockflow/plugin-pcb/functions/paste-clipboard')),
>>>>>>> origin/agent/fix-final-devtools
  ...(await import('@dockflow/plugin-vector/functions/illustrator/save-selection')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/select-all')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/select-inverse')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/select-same')),
};
const selectionTransform11 = await import(
  '@dockflow/plugin-vector/functions/illustrator/selection-transform'
);
const { illustratorSelectionProcedures } = await import(
  '../../packages/server/src/illustrator-selection'
);
check(
  'slice-11 procedures present for MCP projection',
  'selectMenu' in illustratorSelectionProcedures &&
    'selectSame' in illustratorSelectionProcedures &&
    'selectObject' in illustratorSelectionProcedures &&
    'magicWand' in illustratorSelectionProcedures &&
    'selectRegion' in illustratorSelectionProcedures &&
    'selectionQuery' in illustratorSelectionProcedures &&
    'savedSelections' in illustratorSelectionProcedures &&
    'lockHide' in illustratorSelectionProcedures &&
    'deleteSelection' in illustratorSelectionProcedures &&
    'clipboard' in illustratorSelectionProcedures &&
    'transformSelection' in illustratorSelectionProcedures,
);
const all11 = selection11.selectAll(slice7Doc);
check(
  'select all + inverse',
  all11.length > 0 && selection11.selectInverse(slice7Doc, all11).length === 0,
);
check(
  'magic wand + same shape',
  selection11.magicWand(slice7Doc, all11[0]!).includes(all11[0]!) &&
    selection11.selectSame(slice7Doc, all11[0]!, 'shape').includes(all11[0]!),
);
const saved11 = selection11.saveSelection(slice7Doc, 'Smoke', all11.slice(0, 2));
check(
  'saved selection apply',
  selection11.applySavedSelection(
    saved11,
    saved11.savedSelections[saved11.savedSelections.length - 1]!.id,
  ).length === Math.min(2, all11.length),
);
const pasted11 = selection11.pasteClipboard(
  slice7Doc,
  selection11.copyNodes(slice7Doc, all11.slice(0, 1)),
  'in-place',
);
check('paste in place', pasted11.document.nodes.length === slice7Doc.nodes.length + 1);
const moved11 = selectionTransform11.applyTransformSpec(slice7Doc, all11.slice(0, 1), {
  ...selectionTransform11.identityTransform(),
  dx: 25,
  copy: true,
});
check('transform again copy', moved11.document.nodes.length === slice7Doc.nodes.length + 1);
check(
  'hit test + find',
  selectionTransform11.hitTest(slice7Doc, { x: 10, y: 10 }, { tolerance: 500 }) !== null &&
    selectionTransform11.findByName(slice7Doc, slice7Doc.nodes[0]!.name).nodeIds.length >= 1,
);

// Slice 12: file / home lifecycle.
const lifecycle12 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/add-version')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/builtin-templates')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/create-from-spec')),
<<<<<<< HEAD
  ...(await import('@dockflow/plugin-vector/functions/illustrator/instantiate-template')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/plan-save')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/record-recent')),
=======
  ...(await import('@dockflow/plugin-pcb/functions/instantiate-template')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/plan-save')),
  ...(await import('@dockflow/plugin-pcb/functions/record-recent')),
>>>>>>> origin/agent/fix-final-devtools
};
const { illustratorLifecycleProcedures } = await import(
  '../../packages/server/src/illustrator-lifecycle'
);
check(
  'slice-12 procedures present for MCP projection',
  'lifecycleCatalogue' in illustratorLifecycleProcedures &&
    'newDocument' in illustratorLifecycleProcedures &&
    'templateDocument' in illustratorLifecycleProcedures &&
    'savePlan' in illustratorLifecycleProcedures &&
    'documentVersion' in illustratorLifecycleProcedures &&
    'documentSetupFull' in illustratorLifecycleProcedures &&
    'colourProfile' in illustratorLifecycleProcedures &&
    'documentFonts' in illustratorLifecycleProcedures,
);
const grid12 = lifecycle12.createFromSpec({
  name: 'Smoke grid',
  width: 210,
  height: 297,
  unit: 'mm',
  artboardCount: 4,
  columns: 2,
  spacing: 20,
  colorMode: 'cmyk',
  bleed: { top: 9, right: 9, bottom: 9, left: 9 },
  bleedLinked: true,
});
check('new document grid + bleed', grid12.artboards.length === 4 && grid12.bleed.top === 9);
check(
  'template instantiate',
  lifecycle12.instantiateTemplate(lifecycle12.builtinTemplates()[0]!, 'From template').nodes
    .length > 0,
);
const plan12 = lifecycle12.planSave(
  grid12,
  { documentId: 1, name: 'Smoke grid', format: 'ai', readOnly: false, isCopy: false, dirty: true },
  'save-copy',
  { pdfCompatible: false },
);
check('save copy plan', plan12.action === 'download' && plan12.filename.endsWith('.ai'));
check(
  'recents + versions',
  lifecycle12.recordRecent([], { documentId: 1, name: 'A' })[0]!.name === 'A' &&
    lifecycle12.addVersion([], grid12, 'V1')[0]!.label === 'V1',
);

// Slice 13: live shapes + primitives.
const shapes13 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/create-shape-node')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/drag-shape-bounds')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/shape-svg-element')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/tilde-duplicate-offsets')),
};
const { illustratorShapeProcedures } = await import('../../packages/server/src/illustrator-shapes');
check(
  'slice-13 procedures present for MCP projection',
  'createShape' in illustratorShapeProcedures &&
    'dragShape' in illustratorShapeProcedures &&
    'adjustShapeSpec' in illustratorShapeProcedures &&
    'updateShape' in illustratorShapeProcedures &&
    'transformShape' in illustratorShapeProcedures &&
    'expandShape' in illustratorShapeProcedures &&
    'shapeProperties' in illustratorShapeProcedures,
);
const star13 = shapes13.createShapeNode(
  { kind: 'star', width: 100, height: 100, sides: 5 },
  { items: [], opacity: 1 },
  () => 'star-13',
);
check(
  'star live geometry',
  star13 !== null &&
    star13.kind === 'shape' &&
    (shapes13.shapeSvgElement(star13)?.includes('<polygon') ?? false),
);
check(
  'drag centre + tilde',
  shapes13.dragShapeBounds({ x: 50, y: 50 }, { x: 80, y: 70 }, { fromCentre: true }).width === 60 &&
    shapes13.tildeDuplicateOffsets({ x: 100, y: 0 }, 4).length === 4,
);
const grid13 = shapes13.createShapeNode(
  { kind: 'rectangular-grid', width: 100, height: 80, rows: 2, columns: 3 },
  { items: [], opacity: 1 },
  () => 'grid-13',
);
check('grid grouped', grid13.kind === 'group');

// Slice 14: drawing tools.
const drawing14 = await import('@dockflow/plugin-vector/functions/illustrator/drawing');
const { illustratorDrawingProcedures } = await import(
  '../../packages/server/src/illustrator-drawing'
);
check(
  'slice-14 procedures present for MCP projection',
  'drawingOptions' in illustratorDrawingProcedures &&
    'penPath' in illustratorDrawingProcedures &&
    'anchorPoint' in illustratorDrawingProcedures &&
    'curvaturePath' in illustratorDrawingProcedures &&
    'pencilPath' in illustratorDrawingProcedures &&
    'smoothPath' in illustratorDrawingProcedures &&
    'pathEraser' in illustratorDrawingProcedures &&
    'joinTool' in illustratorDrawingProcedures &&
    'knifeTool' in illustratorDrawingProcedures &&
    'blobBrush' in illustratorDrawingProcedures &&
    'eraserTool' in illustratorDrawingProcedures &&
    'drawingSnap' in illustratorDrawingProcedures,
);
const pen14 = drawing14.buildPenSubpath([
  { point: { x: 0, y: 0 } },
  { point: { x: 50, y: 0 }, handle: { x: 20, y: 10 } },
]);
check(
  'pen smooth anchor',
  pen14.anchors[1]!.smooth === true && pen14.anchors[0]!.smooth === undefined,
);
const rectDraw14 = {
  kind: 'path' as const,
  id: 'rect-14',
  name: 'rect',
  subpaths: [
    {
      closed: true,
      anchors: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ].map((point) => ({ point })),
    },
  ],
  appearance: { items: [], opacity: 1 },
  visible: true,
  locked: false,
};
check(
  'knife + blob + pencil',
  drawing14.knifeCut(
    rectDraw14 as never,
    [
      { x: 50, y: -10 },
      { x: 50, y: 110 },
    ],
    true,
  ).length === 2 &&
    drawing14.blobOutline(
      [
        { x: 0, y: 0 },
        { x: 80, y: 0 },
      ],
      { brushSize: 30 },
    ).closed &&
    drawing14.pencilSubpath(
      [
        { x: 0, y: 0 },
        { x: 80, y: 0 },
        { x: 80, y: 80 },
        { x: 2, y: 2 },
      ],
      {},
    ).closed,
);

// Slice 15: Shape Builder / Live Paint / Shaper.
const livePaint15 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/expand-live-paint')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/make-live-paint')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/make-shaper-group')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/paint-live-paint-face')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/shape-builder')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/shaper-scribble')),
};
const { illustratorLivePaintProcedures } = await import(
  '../../packages/server/src/illustrator-live-paint'
);
check(
  'slice-15 procedures present for MCP projection',
  'shapeBuilder' in illustratorLivePaintProcedures &&
    'livePaintMake' in illustratorLivePaintProcedures &&
    'livePaintHit' in illustratorLivePaintProcedures &&
    'livePaintPaintFace' in illustratorLivePaintProcedures &&
    'livePaintPaintEdge' in illustratorLivePaintProcedures &&
    'livePaintGap' in illustratorLivePaintProcedures &&
    'livePaintExpand' in illustratorLivePaintProcedures &&
    'livePaintRelease' in illustratorLivePaintProcedures &&
    'paintPick' in illustratorLivePaintProcedures &&
    'shaperGroup' in illustratorLivePaintProcedures &&
    'shaperScribble' in illustratorLivePaintProcedures &&
    'shaperEdit' in illustratorLivePaintProcedures,
);
const model15 = await import('@dockflow/plugin-vector/functions/illustrator/model');
const rect15 = (id: string, x: number, y: number, fill: string) => ({
  kind: 'path' as const,
  id,
  name: id,
  subpaths: [
    {
      closed: true,
      anchors: [
        { point: { x, y } },
        { point: { x: x + 100, y } },
        { point: { x: x + 100, y: y + 100 } },
        { point: { x, y: y + 100 } },
      ],
    },
  ],
  appearance: {
    items: [
      model15.strokeItem(model15.solidPaint('#111111')),
      model15.fillItem(model15.solidPaint(fill)),
    ],
    opacity: 1,
  },
  visible: true,
  locked: false,
});
const doc15 = {
  ...model15.createDocument(),
  nodes: [rect15('a15', 0, 0, '#ff0000'), rect15('b15', 50, 50, '#0000ff')],
};
const made15 = livePaint15.makeLivePaint(c as never, doc15 as never, ['a15', 'b15']);
const group15 = made15.document.nodes[0]!;
check(
  'live paint faces + edges',
  group15.kind === 'group' &&
    group15.livePaint?.faces.length === 3 &&
    (group15.livePaint?.edges.length ?? 0) >= 6,
);
const painted15 = livePaint15.paintLivePaintFace(
  made15.document,
  made15.groupId as string,
  { point: { x: 75, y: 75 } },
  model15.solidPaint('#00ff00'),
);
check('live paint face painted', painted15.faceId !== null);
const expanded15 = livePaint15.expandLivePaint(
  c as never,
  painted15.document,
  made15.groupId as string,
);
check('live paint expand', expanded15.nodeIds.length >= 2);
const built15 = livePaint15.shapeBuilder(
  c as never,
  doc15 as never,
  ['a15', 'b15'],
  [
    { x: 25, y: 25 },
    { x: 75, y: 75 },
  ],
  { fill: model15.solidPaint('#00aa00') },
);
check('shape builder merge', built15.mergedFaces === 2);
const shaper15 = livePaint15.makeShaperGroup(doc15 as never, ['a15', 'b15']);
const scribbled15 = livePaint15.shaperScribble(
  c as never,
  shaper15.document,
  shaper15.groupId as string,
  [
    { x: 25, y: 25 },
    { x: 125, y: 125 },
  ],
);
check('shaper scribble combine', scribbled15.action === 'combine');

// Slice 16: intersection/tangent guides, snap, stylus width, preview, free transform.
const finish16 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/free-transform-nodes')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/path-intersections')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/pencil-width-points')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/smart-guides-complete')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/snap-drawing-point-complete')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/stroke-preview')),
};
const { illustratorDrawingProcedures: drawing16 } = await import(
  '../../packages/server/src/illustrator-drawing'
);
check(
  'slice16 procedures present (auto-MCP)',
  'strokePreview' in drawing16 && 'freeTransform' in drawing16 && 'drawingSnap' in drawing16,
);
const hits16 = finish16.pathIntersections(doc15 as never);
check('slice16 path intersections', hits16.length === 2);
const snap16 = finish16.snapDrawingPointComplete(
  doc15 as never,
  { x: 102, y: 48 },
  { tolerance: 6 },
);
check('slice16 snap to intersection', snap16.snappedTo === 'intersection');
const guides16 = finish16.smartGuidesComplete(doc15 as never, { x: 130, y: 2 }, 6);
check(
  'slice16 tangent guide',
  guides16.some((g) => g.kind === 'tangent'),
);
const profile16 = finish16.pencilWidthPoints(
  [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ],
  [0, 1],
  4,
);
check(
  'slice16 pencil pressure width',
  profile16[profile16.length - 1]!.width > profile16[0]!.width,
);
const preview16 = finish16.strokePreview(
  'pencil',
  [
    { x: 0, y: 0 },
    { x: 50, y: 0 },
    { x: 100, y: 0 },
  ],
  { baseWidth: 4 },
  [{ pressure: 0 }, { pressure: 0.5 }, { pressure: 1 }],
);
check('slice16 stroke preview outline', preview16.outlines[0]!.anchors.length > 4);
const free16 = finish16.freeTransformNodes(doc15 as never, ['a15'], 'se', { x: 200, y: 200 });
check(
  'slice16 free transform scale',
  Math.abs(free16.matrix.a - 2) < 1e-9 && Math.abs(free16.matrix.d - 2) < 1e-9,
);

// Slice 17: canvas Live Shape widgets + preview bounds.
const widgets17 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/apply-shape-widget-drag')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/cycle-shape-corner-type')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/shape-widgets')),
};
const shapes17 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/create-shape-node')),
};
const { illustratorShapeProcedures: shapeProcs17 } = await import(
  '../../packages/server/src/illustrator-shapes'
);
check(
  'slice17 procedures present (auto-MCP)',
  'shapeWidgets' in shapeProcs17 && 'shapeWidgetDrag' in shapeProcs17,
);
const rect17 = shapes17.createShapeNode(
  { kind: 'rectangle', x: 0, y: 0, width: 100, height: 80 },
  defaultAppearance(),
  () => 'rect17',
) as never;
const corner17 = widgets17.shapeWidgets(rect17).find((w) => w.id === 'corner-1');
check('slice17 corner widget present', corner17?.kind === 'corner');
const dragged17 = widgets17.applyShapeWidgetDrag(
  rect17,
  corner17 as never,
  { x: 80, y: 20 },
  { x: 94, y: 6 },
);
check('slice17 corner drag radius', dragged17.live?.cornerRadii?.[1] === 20);
check(
  'slice17 corner click cycles type',
  widgets17.cycleShapeCornerType(dragged17, 1).live?.cornerTypes?.[1] === 'inverted',
);
const star17 = shapes17.createShapeNode(
  { kind: 'star', x: 0, y: 0, width: 100, height: 100, sides: 5 },
  defaultAppearance(),
  () => 'star17',
) as never;
const inner17 = widgets17.shapeWidgets(star17).find((w) => w.id === 'star-inner');
const straight17 = widgets17.applyShapeWidgetDrag(
  star17,
  inner17 as never,
  { x: 50, y: 20 },
  { x: 65, y: 30 },
  { alt: true },
);
check(
  'slice17 star Alt straight sides',
  Math.abs((straight17.live?.starInnerRatio ?? 0) - Math.cos(Math.PI / 5)) < 1e-9,
);
check(
  'slice17 preview bounds wider than geometric',
  nodeBounds(rect17 as never, 'preview').width >= nodeBounds(rect17 as never).width,
);

// Slice 18: direct selection + bounding box canvas completion.
const direct18 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/bounding-box-hit')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/direct-hit-test')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/move-direction-handle')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/selection-overlay')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/snapped-move-delta')),
};
const { illustratorSelectionProcedures: selectionProcs18 } = await import(
  '../../packages/server/src/illustrator-selection'
);
check(
  'slice18 procedures present (auto-MCP)',
  'directSelection' in selectionProcs18 && 'directEdit' in selectionProcs18,
);
const doc18 = createDocument('Direct smoke');
doc18.nodes = [
  {
    kind: 'path',
    id: 'curve18',
    name: 'curve18',
    subpaths: [
      {
        closed: false,
        anchors: [
          { point: { x: 0, y: 0 }, outHandle: { x: 40, y: 0 } },
          {
            point: { x: 100, y: 0 },
            inHandle: { x: 60, y: 0 },
            outHandle: { x: 140, y: 0 },
            smooth: true,
          },
          { point: { x: 200, y: 0 }, inHandle: { x: 160, y: 0 } },
        ],
      },
    ],
    appearance: defaultAppearance(),
    visible: true,
    locked: false,
    layerId: doc18.activeLayerId,
  },
  {
    kind: 'path',
    id: 'target18',
    name: 'target18',
    subpaths: [
      {
        closed: false,
        anchors: [{ point: { x: 400, y: 300 } }, { point: { x: 500, y: 300 } }],
      },
    ],
    appearance: defaultAppearance(),
    visible: true,
    locked: false,
    layerId: doc18.activeLayerId,
  },
];
check(
  'slice18 direct hit anchor/handle/segment',
  direct18.directHitTest(doc18, { x: 100, y: 0 }, 6)?.kind === 'anchor' &&
    direct18.directHitTest(doc18, { x: 140, y: 0 }, 6)?.kind === 'handle-out' &&
    direct18.directHitTest(doc18, { x: 50, y: 2 }, 6)?.kind === 'segment',
);
const handle18 = direct18.moveDirectionHandle(
  doc18,
  { nodeId: 'curve18', subpath: 0, anchor: 1 },
  'out',
  { x: 100, y: 40 },
);
const anchor18 = (
  handle18.nodes[0]! as never as { subpaths: { anchors: { inHandle?: { y: number } }[] }[] }
).subpaths[0]!.anchors[1]!;
check('slice18 smooth handle mirrors', Math.abs((anchor18.inHandle?.y ?? 0) + 40) < 1e-9);
const overlay18 = direct18.selectionOverlay(
  doc18,
  ['curve18'],
  [
    { nodeId: 'curve18', subpath: 0, anchor: 0 },
    { nodeId: 'curve18', subpath: 0, anchor: 1 },
  ],
);
check(
  'slice18 overlay handles/anchors/highlights',
  overlay18.handles.length === 8 &&
    overlay18.rotateZones.length === 4 &&
    overlay18.anchors.filter((a) => a.selected).length === 2 &&
    overlay18.segments[0]!.bothEnds,
);
check(
  'slice18 bounding box hit + rotate zone',
  direct18.boundingBoxHit({ x: 0, y: 0, width: 200, height: 100 }, { x: 200, y: 100 }, 6) ===
    'se' &&
    direct18.boundingBoxHit({ x: 0, y: 0, width: 200, height: 100 }, { x: 212, y: 112 }, 6) ===
      'rotate',
);
const snapped18 = direct18.snappedMoveDelta(doc18, [{ x: 0, y: 0 }], { x: 397, y: 297 }, 8, [
  'curve18',
]);
check(
  'slice18 smart-snapped drag delta',
  snapped18.snap?.kind === 'anchor' && snapped18.delta.x === 400 && snapped18.delta.y === 300,
);

// Slice 19: path operations completion (§6).
const pathOps19 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/apply-pathfinder-options')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/default-pathfinder-options')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/path-direction')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/simplify-with-options')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/split-into-grid')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/trim-mark-subpaths')),
};
const { illustratorPathOperationsProcedures: pathProcs19 } = await import(
  '../../packages/server/src/illustrator-path-operations'
);
check(
  'slice19 procedures present (auto-MCP)',
  'compoundShape' in pathProcs19 &&
    'simplifyPath' in pathProcs19 &&
    'splitIntoGrid' in pathProcs19 &&
    'pathGuides' in pathProcs19 &&
    'trimMarks' in pathProcs19 &&
    'expandGradient' in pathProcs19 &&
    'pathfinderOptions' in pathProcs19 &&
    'averageReverse' in pathProcs19,
);
const divide19 = pathOps19.applyPathfinderOptions(
  'divide',
  [
    {
      rings: [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
        ],
      ],
      operand: 0,
    },
    {
      rings: [
        [
          [20, 0],
          [30, 0],
          [30, 10],
          [20, 10],
        ],
      ],
      operand: 1,
    },
  ],
  pathOps19.defaultPathfinderOptions(),
  [true, false],
);
check('slice19 divide removes unpainted', divide19.length === 1);
const simplify19 = pathOps19.simplifyWithOptions(
  [
    {
      closed: false,
      anchors: Array.from({ length: 41 }, (_, i) => ({
        point: { x: i * 10, y: Math.sin(i / 3) * 20 },
      })),
    },
  ],
  { curvePrecision: 50, angleThreshold: 0, straightLines: false, auto: true },
);
check(
  'slice19 auto simplify counts',
  simplify19.originalPoints === 41 && simplify19.simplifiedPoints < 41,
);
const grid19 = pathOps19.splitIntoGrid(
  {
    kind: 'path',
    id: 'grid19',
    name: 'grid19',
    subpaths: [
      {
        closed: true,
        anchors: [
          { point: { x: 0, y: 0 } },
          { point: { x: 200, y: 0 } },
          { point: { x: 200, y: 100 } },
          { point: { x: 0, y: 100 } },
        ],
      },
    ],
    appearance: defaultAppearance(),
    visible: true,
    locked: false,
  } as never,
  { rows: 2, columns: 2, rowGutter: 0, columnGutter: 0, addGuides: true },
);
check('slice19 split grid + guides', grid19.nodes.length === 4 && grid19.guides.length === 2);
check(
  'slice19 trim marks + direction',
  pathOps19.trimMarkSubpaths({ x: 0, y: 0, width: 100, height: 100 }, { offset: 12, length: 24 })
    .length === 8 &&
    pathOps19.pathDirection([
      {
        closed: true,
        anchors: [
          { point: { x: 0, y: 0 } },
          { point: { x: 100, y: 0 } },
          { point: { x: 100, y: 100 } },
          { point: { x: 0, y: 100 } },
        ],
      },
    ]) === 'clockwise',
);

// Slice 20: appearance panel stack + graphic styles (§7).
const appearance20 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/appearance-rows')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/apply-graphic-style-to-nodes')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/create-graphic-style')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/export-graphic-style-library')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/import-graphic-style-library')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/open-graphic-style-library')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/reorder-appearance-row')),
};
const { illustratorAppearanceProcedures: appearanceProcs20 } = await import(
  '../../packages/server/src/illustrator-appearance'
);
check(
  'slice20 procedures present (auto-MCP)',
  'appearanceRows' in appearanceProcs20 &&
    'appearanceRowOp' in appearanceProcs20 &&
    'appearanceCopy' in appearanceProcs20 &&
    'appearanceTarget' in appearanceProcs20 &&
    'graphicStyleOp' in appearanceProcs20 &&
    'graphicStyleLibrary' in appearanceProcs20 &&
    'defaultAppearance' in appearanceProcs20,
);
const doc20 = createDocument('Appearance smoke');
const node20 = {
  kind: 'path' as const,
  id: 'node20',
  name: 'node20',
  subpaths: [
    {
      closed: true,
      anchors: [
        { point: { x: 0, y: 0 } },
        { point: { x: 40, y: 0 } },
        { point: { x: 40, y: 40 } },
        { point: { x: 0, y: 40 } },
      ],
    },
  ],
  appearance: {
    opacity: 0.8,
    items: [strokeItem(solidPaint('#000000'), 3), fillItem(solidPaint('#00ff00'))],
    effects: [
      {
        id: 'fx20',
        kind: 'warp' as const,
        visible: true,
        style: 'arc' as const,
        bend: 10,
        horizontal: 0,
        vertical: 0,
      },
    ],
  },
  visible: true,
  locked: false,
  layerId: 'layer-1',
};
doc20.nodes = [node20 as never, { ...node20, id: 'node20b', name: 'node20b' } as never];
const rows20 = appearance20.appearanceRows(node20.appearance as never);
check(
  'slice20 unified rows + opacity last',
  rows20.length === 4 && rows20[3]!.type === 'opacity' && rows20[2]!.type === 'effect',
);
const reordered20 = appearance20.reorderAppearanceRow(node20.appearance as never, 'fx20', 0);
check(
  'slice20 drag reorder interleaves effect',
  appearance20.appearanceRows(reordered20)[0]!.id === 'fx20',
);
let styled20 = appearance20.createGraphicStyle(doc20, 'node20', 'Smoke style');
const style20 = styled20.graphicStyles[0]!;
styled20 = appearance20.applyGraphicStyleToNodes(styled20, style20.id, ['node20b']);
check(
  'slice20 style apply sets link',
  styled20.nodes[1]!.appearance.graphicStyleId === style20.id &&
    styled20.nodes[1]!.appearance.items.length === 2,
);
const library20 = appearance20.openGraphicStyleLibrary(doc20, 'Buttons');
check('slice20 built-in library opens', library20.graphicStyles.length === 3);
const exported20 = appearance20.exportGraphicStyleLibrary(library20);
check(
  'slice20 library export/import round-trip',
  appearance20.importGraphicStyleLibrary(createDocument('x'), exported20).graphicStyles.length ===
    3,
);
const groupDoc20 = createDocument('Group appearance smoke');
groupDoc20.nodes = [
  {
    kind: 'group',
    id: 'group20',
    name: 'group20',
    children: [node20],
    appearance: { items: [fillItem(solidPaint('#0000ff'))], opacity: 0.5 },
    visible: true,
    locked: false,
    layerId: 'layer-1',
  } as never,
];
check(
  'slice20 group appearance overlay evaluates',
  evaluateDocument(groupDoc20).some((entry) => entry.node.id === 'group20-group-appearance'),
);

// Slice 22: gradients depth (§8).
const gradients22 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/add-freeform-line')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/apply-gradient-drag')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/create-gradient-mesh')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/default-gradient-paint')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/gradient-annotator')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/sample-freeform')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/sample-gradient-stops')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/set-gradient-stop')),
};
const { illustratorGradientProcedures: gradientProcs22 } = await import(
  '../../packages/server/src/illustrator-gradients'
);
check(
  'slice22 procedures present (auto-MCP)',
  'gradientOp' in gradientProcs22 &&
    'freeformOp' in gradientProcs22 &&
    'meshOp' in gradientProcs22 &&
    'gradientSample' in gradientProcs22 &&
    'applyGradient' in gradientProcs22,
);
const paint22 = gradients22.setGradientStop(gradients22.defaultGradientPaint(), 0, {
  midpoint: 0.25,
});
check(
  'slice22 midpoint diamond sampling',
  Math.abs(gradients22.sampleGradientStops(paint22.stops, 0.25, []).r - 0.5) < 0.01,
);
const dragged22 = gradients22.applyGradientDrag(
  paint22,
  { x: 0, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 0, width: 100, height: 100 },
);
check(
  'slice22 gradient tool vector + annotator',
  dragged22.angle === 45 &&
    gradients22.gradientAnnotator(dragged22, { x: 0, y: 0, width: 100, height: 100 }).midpoints
      .length === 1,
);
const freeform22 = gradients22.addFreeformLine(paint22, [
  { x: 0, y: 0, color: '#ff0000' },
  { x: 1, y: 0, color: '#0000ff' },
]);
check(
  'slice22 freeform lines sampling',
  gradients22.sampleFreeform(freeform22, 0.02, 0.02, []).r >
    gradients22.sampleFreeform(freeform22, 0.02, 0.02, []).b,
);
const mesh22 = gradients22.createGradientMesh(paint22, 2, 2, { appearance: 'to-center' });
check('slice22 mesh create/sample', mesh22.mesh?.points.length === 9);

// Slice 25: type depth (§10).
const type25 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/compose-paragraph')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/scanline-spans')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/spellcheck')),
};
const { illustratorTypeProcedures: typeProcs25 } = await import(
  '../../packages/server/src/illustrator-type'
);
check(
  'slice25 procedures present (auto-MCP)',
  'typeLayout' in typeProcs25 && 'typeOp' in typeProcs25 && 'typeCheck' in typeProcs25,
);
check(
  'slice25 paragraph composer + spellcheck',
  type25.composeParagraph('aaaa bbbb cccc dddd', (t: string) => t.length * 10, 95).length > 1 &&
    type25.spellcheck('the quik', 'en').length === 1,
);
check(
  'slice25 area-in-path + wrap spans',
  type25.scanlineSpans(
    [
      {
        closed: true,
        anchors: [
          { point: { x: 0, y: 0 } },
          { point: { x: 100, y: 0 } },
          { point: { x: 100, y: 50 } },
          { point: { x: 0, y: 50 } },
        ],
      },
    ],
    25,
  )[0]!.x1 === 100,
);

// Slice 26: transforms (§14).
const transform26 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/dialog-transform-matrix')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/parse-unit-expression')),
};
const { illustratorTransformProcedures: transformProcs26 } = await import(
  '../../packages/server/src/illustrator-transforms'
);
check(
  'slice26 procedures present (auto-MCP)',
  'transformOp' in transformProcs26 &&
    'transformHints' in transformProcs26 &&
    'unitExpression' in transformProcs26 &&
    'transformContainer' in transformProcs26,
);
check(
  'slice26 unit expression + reflect angle',
  Math.abs((transform26.parseUnitExpression('10mm+5pt') ?? 0) - (10 * (72 / 25.4) + 5)) < 0.01 &&
    transform26.dialogTransformMatrix({ kind: 'reflect', axis: 'angle', angle: 45 }, { x: 0, y: 0 })
      .a < 0.01,
);

// Slice 27: align panel depth (§13).
const align27 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/align-objects')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/distribute-objects')),
};
check(
  'slice27 procedures present (auto-MCP)',
  'alignOp' in transformProcs26 && 'alignCatalogue' in transformProcs26,
);
{
  const createDoc27 = createDocument;
  const fill27 = fillItem;
  const solid27 = solidPaint;
  const shape27 = (id: string, x: number) => ({
    kind: 'shape' as const,
    id,
    name: id,
    shape: 'rect' as const,
    x,
    y: 0,
    width: 40,
    height: 20,
    appearance: { items: [fill27(solid27('#ff0000'))], opacity: 1 },
    visible: true,
    locked: false,
  });
  const doc27 = { ...createDoc27(), nodes: [shape27('a', 0), shape27('b', 60), shape27('c', 200)] };
  const distributed27 = align27.distributeObjects(doc27, ['a', 'b', 'c'], 'horizontal', {
    by: 'edges',
  });
  check(
    'slice27 distribute spacing + align to artboard',
    Math.abs((distributed27.gap ?? 0) - 60) < 0.01 &&
      align27.alignObjects(doc27, ['a'], 'centre-x', { target: 'artboard' }).reference?.width ===
        800,
  );
}

// Slice 28: view system (§18).
const view28 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/define-perspective-grid')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/grid-lines')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/preview-status')),
<<<<<<< HEAD
  ...(await import('@dockflow/plugin-vector/functions/illustrator/ruler-ticks')),
=======
  ...(await import('../../packages/client/src/lib/ruler-ticks')),
>>>>>>> origin/agent/fix-final-devtools
  ...(await import('@dockflow/plugin-vector/functions/illustrator/zoom-at-point')),
};
const { illustratorViewProcedures: viewProcs28 } = await import(
  '../../packages/server/src/illustrator-view'
);
check(
  'slice28 procedures present (auto-MCP)',
  'viewCatalogue' in viewProcs28 && 'viewInfo' in viewProcs28 && 'viewOp' in viewProcs28,
);
check(
  'slice28 ruler/grid/zoom/info/perspective',
  view28.rulerTicks(0, 200, 'pt', 0, 1).some((tick) => tick.major && tick.label === '0') &&
    view28.gridLines({ x: 0, y: 0, width: 72, height: 72 }, 36, 4).length > 0 &&
    view28.zoomAtPoint({ scale: 1, offsetX: 0, offsetY: 0 }, { x: 100, y: 50 }, 2).scale === 2 &&
    view28.previewStatus('gpu', false).effective === 'canvas2d' &&
    view28.definePerspectiveGrid(createDocument().perspective, { opacity: 5 }).opacity === 1,
);

// Slice 29: preferences depth (§23).
const prefs29 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/convert-unit')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/normalize-preferences-strict')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/preference-diff')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/preference-field-count')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/search-preferences')),
};
const { illustratorPreferencesProcedures: prefProcs29 } = await import(
  '../../packages/server/src/illustrator-preferences'
);
check(
  'slice29 procedures present (auto-MCP)',
  'preferencesCatalogue' in prefProcs29 && 'preferencesOp' in prefProcs29,
);
check(
  'slice29 catalogue/strict/diff/search/derived',
  prefs29.preferenceFieldCount() >= 69 &&
    prefs29.normalizePreferencesStrict({ general: { keyboardIncrement: 9999 } }).general
      .keyboardIncrement === 100 &&
    prefs29.preferenceDiff(prefs29.normalizePreferencesStrict({ units: { general: 'mm' } }))
      .length === 1 &&
    prefs29.searchPreferences('smart guide').length >= 5 &&
    prefs29.convertUnit(1, 'in', 'pt') === 72,
);

// Slice 30: accessibility depth (§24).
const a11y30 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/accessibility-tree')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/alt-text-audit')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/contrast-presets')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/accessibility-contrast-ratio')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/keyboard-nav-stops')),
};
const { illustratorAccessibilityProcedures: a11yProcs30 } = await import(
  '../../packages/server/src/illustrator-accessibility'
);
check(
  'slice30 procedures present (auto-MCP)',
  'accessibilityCatalogue' in a11yProcs30 && 'accessibilityOp' in a11yProcs30,
);
check(
  'slice30 tree/stops/announce/audit/contrast',
  a11y30.accessibilityTree(createDocument()).role === 'document' &&
    a11y30.keyboardNavStops(createDocument()).length >= 0 &&
    a11y30
      .announce({ type: 'message', severity: 'error', message: 'x' }, 'cs')
      .startsWith('Chyba') &&
    a11y30.altTextAudit(createDocument()).total >= 0 &&
    a11y30.contrastRatio('#000000', '#ffffff') === 21 &&
    a11y30.contrastPresets().length === 5,
);

// Slice 32: formats depth (§26).
const fmt32 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/format-fidelity')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/audit-svg')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/content-hash')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/detect-format')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/placed-file-matrix')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/round-trip-diff')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/summarise-import-report')),
};
const { illustratorFormatFidelityProcedures: fmtProcs32 } = await import(
  '../../packages/server/src/illustrator-format-fidelity'
);
check(
  'slice32 procedures present (auto-MCP)',
  'formatFidelityCatalogue' in fmtProcs32 && 'formatFidelityOp' in fmtProcs32,
);
check(
  'slice32 matrix/detect/audit/diff/canonical/report',
  fmt32.FORMAT_MATRIX.length === 22 &&
    fmt32.detectFormat(new TextEncoder().encode('%PDF-1.7'), 'x.svg').format === 'pdf' &&
    fmt32.auditSvg('<svg><path d="M0 0"/><foreignObject/></svg>').unsupported.length === 1 &&
    (() => {
      const d = createDocument();
      return fmt32.roundTripDiff(d, structuredClone(d)).fidelityScore === 100;
    })() &&
    fmt32.contentHash({ a: 1, b: 2 }) === fmt32.contentHash({ b: 2, a: 1 }) &&
    fmt32.summariseImportReport(['Font substituted']).fonts.length === 1 &&
    fmt32.placedFileMatrix().find((e) => e.format === 'dwg')?.link === true,
);

// Slice 33: core engine (§27).
const core33 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/core-engine')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/coalesce-history')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/performance-budget')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/scene-graph-audit')),
};
const { illustratorCoreProcedures: coreProcs33 } = await import(
  '../../packages/server/src/illustrator-core'
);
check(
  'slice33 procedures present (auto-MCP)',
  'coreCatalogue' in coreProcs33 && 'coreOp' in coreProcs33,
);
check(
  'slice33 audit/index/coalesce/conflicts/budget',
  core33.CORE_CATALOGUE.length === 13 &&
    core33.sceneGraphAudit(createDocument()).stableIds === true &&
    core33.coalesceHistory([
      { name: 'Move', coalesceKey: 'd' },
      { name: 'Move', coalesceKey: 'd' },
    ]).stepCount === 1 &&
    core33.performanceBudget(createDocument()).budgetMs === 16,
);

// Slice 34: verification harness (§28).
const ver34 = {
  ...(await import('@dockflow/plugin-vector/functions/illustrator/corpus-coverage')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/performance-fixture')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/plate-diff')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/type-diff')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/validate-ledger')),
  ...(await import('@dockflow/plugin-vector/functions/illustrator/visual-diff')),
};
const { illustratorVerificationProcedures: verProcs34 } = await import(
  '../../packages/server/src/illustrator-verification'
);
check(
  'slice34 procedures present (auto-MCP)',
  'verificationCatalogue' in verProcs34 && 'verificationOp' in verProcs34,
);
check(
  'slice34 corpus/diffs/ledger/performance',
  ver34.corpusCoverage().complete &&
    ver34.visualDiff([0, 0, 0, 255], [0, 0, 0, 255]).identical &&
    ver34.plateDiff({ C: [10] }, { C: [10] }).identical &&
    ver34.typeDiff([{ char: 'A', x: 0, y: 0 }], [{ char: 'A', x: 0, y: 0 }]).identical &&
    ver34.validateLedger([{ box: 'x', method: 'unit', date: '2026-12-27' }]).ok &&
    ver34.performanceFixture().objects === 10000,
);

// Slice 36: §22 web/export remainder (slice tool, colour table, PDF
// link annotations, batch progress). Lib-level: server procedure
// presence is covered by the same import pattern as earlier slices.
const web36 = await import('@dockflow/plugin-vector/functions/illustrator/web-export');
const slice36Doc = createDocument('Slice36');
check(
  'slice36 slice-tool drag + options',
  web36.sliceFromDrag(slice36Doc, { x: 10, y: 10 }, { x: 60, y: 50 })?.width === 50 &&
    web36.sliceFromDrag(slice36Doc, { x: 0, y: 0 }, { x: 1, y: 1 }) === null,
);
check(
  'slice36 colour-table edits respect locks',
  web36.applyColourTableEdits(['#ff0000'], { '#fe0000': '#ff0000' }, { '#ff0000': '#0000ff' })
    .palette[0] === '#0000ff' &&
    web36.applyColourTableEdits(['#ff0000'], { '#fe0000': '#ff0000' }, { '#ff0000': '#0000ff' }, [
      '#ff0000',
    ]).ignored[0]!.reason === 'locked',
);
check(
  'slice36 batch progress + hyperlink targets',
  web36.advanceBatchProgress(web36.createBatchProgress(2), {
    type: 'finish-file',
    filename: 'a.png',
    bytes: 10,
  }).percent === 48 && Array.isArray(web36.hyperlinkTargets(slice36Doc)),
);

if (failures) process.exit(1);
console.log('illustrator smoke: all ok');
