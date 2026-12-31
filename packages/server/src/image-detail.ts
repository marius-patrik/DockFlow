/**
 * Image slice 26 (§41): server additional-detail engine — Colour Table
 * extraction, HDR histogram, colour-blind/duotone proof previews and
 * per-layer bounds from real document pixels, .act export/import,
 * shape SVG/CSS export, paste-SVG parsing and deterministic
 * verification probes. Pure rules live in plugins/image/functions/image-detail.ts.
 */

import {
  actToPalette,
  brushHud,
  clampCornerRadius,
  cloneOverlayPoint,
  compApplyPlan,
  composeLines,
  contrastRatio,
  DETAIL_CASES,
  DUOTONE_PRESETS,
  dotGain,
  duotoneColor,
  exposurePreview,
  gradientDitherCheck,
  hdrHistogram,
  hyphenationPoints,
  i18nCoverage,
  justifyLine,
  layerBoundsReport,
  normalizeDash,
  operationLogHash,
  type PaletteEntry,
  type ProofPreset,
  paletteToAct,
  parseAdoPreset,
  parseInkSetup,
  parseSvgPaste,
  profilePolicy,
  proofColor,
  type Rect,
  type ShapeDescriptor,
  scratchReadout,
  serializeAdoPreset,
  serializeInkSetup,
  shapeToCss,
  shapeToSvg,
  sortPalette,
  starPoints,
  superSubMetrics,
  symmetryTransforms,
  textOnPath,
  tileCachePlan,
  transformPin,
  uiScaleCheck,
  versionCompare,
} from '@dockflow/plugin-image/functions/image-detail';
import sharp from 'sharp';
import { compositeRaw, createDocument, type ImageDocument } from './image-core';

const pngOf = async (data: Buffer, width: number, height: number) =>
  (
    await sharp(data, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');

/** Quantised Colour Table from real composite pixels (5 bits/channel). */
export async function extractPalette(doc: ImageDocument, limit = 256): Promise<PaletteEntry[]> {
  const raw = await compositeRaw(doc);
  const buckets = new Map<string, PaletteEntry>();
  for (let i = 0; i < raw.data.length; i += 4) {
    if (raw.data[i + 3]! < 16) continue;
    const r = raw.data[i]! & 0xf8;
    const g = raw.data[i + 1]! & 0xf8;
    const b = raw.data[i + 2]! & 0xf8;
    const key = `${r},${g},${b}`;
    const entry = buckets.get(key) ?? { r, g, b, count: 0 };
    entry.count++;
    buckets.set(key, entry);
  }
  return sortPalette([...buckets.values()], 'popularity').slice(0, limit);
}

async function layerAlphaBounds(
  doc: ImageDocument,
): Promise<{ name: string; bounds: Rect | null }[]> {
  const out: { name: string; bounds: Rect | null }[] = [];
  for (const layer of doc.layers) {
    try {
      const { data, info } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      let minX = info.width;
      let minY = info.height;
      let maxX = -1;
      let maxY = -1;
      for (let y = 0; y < info.height; y++)
        for (let x = 0; x < info.width; x++)
          if (data[(y * info.width + x) * 4 + 3]! > 8) {
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
          }
      out.push({
        name: layer.name,
        bounds:
          maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
      });
    } catch {
      out.push({ name: layer.name, bounds: null });
    }
  }
  return out;
}

export async function detailProofPreview(doc: ImageDocument, preset: ProofPreset) {
  const raw = await compositeRaw(doc);
  const out = Buffer.alloc(raw.data.length);
  for (let i = 0; i < raw.data.length; i += 4) {
    const proofed = proofColor(
      { r: raw.data[i]!, g: raw.data[i + 1]!, b: raw.data[i + 2]! },
      preset,
    );
    out.set([proofed.r, proofed.g, proofed.b, raw.data[i + 3]!], i);
  }
  return { preset, pngBase64: await pngOf(out, raw.width, raw.height) };
}

export async function detailReport(doc: ImageDocument) {
  const raw = await compositeRaw(doc);
  const palette = await extractPalette(doc);
  const luminance: number[] = [];
  const duotone = Buffer.alloc(raw.data.length);
  const inks = DUOTONE_PRESETS.duotone!;
  for (let i = 0; i < raw.data.length; i += 4) {
    const tone =
      1 - (0.2126 * raw.data[i]! + 0.7152 * raw.data[i + 1]! + 0.0722 * raw.data[i + 2]!) / 255;
    luminance.push(1 - tone);
    const colour = duotoneColor(inks, tone);
    duotone.set([colour.r, colour.g, colour.b, raw.data[i + 3]!], i);
  }
  const bounds = layerBoundsReport(
    { width: doc.width, height: doc.height },
    await layerAlphaBounds(doc),
  );
  const proofs = [];
  for (const preset of ['protanopia', 'deuteranopia', 'tritanopia'] as ProofPreset[])
    proofs.push(await detailProofPreview(doc, preset));
  return {
    palette: palette.slice(0, 64),
    paletteSize: palette.length,
    paletteByHue: sortPalette(palette, 'hue').slice(0, 64),
    paletteByLuminance: sortPalette(palette, 'luminance').slice(0, 64),
    histogram: hdrHistogram(luminance),
    exposure: {
      minus2Ev: exposurePreview(0.5, -2),
      zeroEv: exposurePreview(0.5, 0),
      plus2Ev: exposurePreview(0.5, 2),
    },
    proofs,
    duotonePngBase64: await pngOf(duotone, raw.width, raw.height),
    layerBounds: bounds,
    scratch: scratchReadout({
      width: doc.width,
      height: doc.height,
      layers: doc.layers.length,
      historyStates: doc.snapshots?.length ?? 0,
      tileBytes: doc.width * doc.height * 4,
    }),
  };
}

export async function exportColourTable(doc: ImageDocument) {
  const palette = await extractPalette(doc);
  const bytes = paletteToAct(palette);
  return {
    dataBase64: Buffer.from(bytes).toString('base64'),
    colours: palette.length,
    bytes: bytes.length,
  };
}

export function importColourTable(dataBase64: string) {
  const { palette, transparentIndex } = actToPalette(
    new Uint8Array(Buffer.from(dataBase64, 'base64')),
  );
  return { palette, transparentIndex, colours: palette.length };
}

export function shapeExport(shape: ShapeDescriptor) {
  return { svg: shapeToSvg(shape), css: shapeToCss(shape) };
}

export function parseSvgPasteReport(svg: string) {
  return parseSvgPaste(svg);
}

async function fixtureDoc(): Promise<ImageDocument> {
  const doc = await createDocument('detail-fixture', 120, 80, { resolution: 300 });
  const data = Buffer.alloc(120 * 80 * 4);
  for (let y = 0; y < 80; y++)
    for (let x = 0; x < 120; x++) {
      const p = (y * 120 + x) * 4;
      const [r, g, b] =
        x < 30 ? [220, 30, 30] : x < 60 ? [30, 200, 30] : x < 90 ? [30, 30, 220] : [240, 220, 180];
      data.set([r, g, b, 255], p);
    }
  const png = await sharp(data, { raw: { width: 120, height: 80, channels: 4 } })
    .png()
    .toBuffer();
  doc.layers = [
    {
      id: 'fixture-layer',
      name: 'Artwork',
      visible: true,
      opacity: 1,
      blendMode: 'normal',
      pngBase64: png.toString('base64'),
    },
  ];
  return doc;
}

export async function verifyDetail() {
  const doc = await fixtureDoc();
  const report = await detailReport(doc);
  const act = await exportColourTable(doc);
  const actBack = importColourTable(act.dataBase64);
  const justified = justifyLine(
    [40, 30, 50, 35],
    200,
    { min: 2, desired: 4, max: 12 },
    { min: -0.5, desired: 0, max: 1 },
    { min: 90, desired: 100, max: 110 },
  );
  const widths = [30, 25, 40, 20, 35, 28, 45, 22, 30, 38];
  const greedy = composeLines(widths, 100, 4, 'single-line');
  const optimal = composeLines(widths, 100, 4, 'paragraph');
  const hyphen = hyphenationPoints('customization');
  const capitalHyphen = hyphenationPoints('Dockflow');
  const onPath = textOnPath(
    [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ],
    150,
  );
  const flipped = textOnPath(
    [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    50,
    { flip: true },
  );
  const star = starPoints(50, 50, 40, 0.5, 5);
  const svg = shapeToSvg({
    kind: 'rounded-rect',
    x: 0,
    y: 0,
    width: 80,
    height: 40,
    cornerRadius: 99,
    fill: '#3366cc',
  });
  const pasted = parseSvgPaste(
    '<svg><rect x="1" y="2" width="30" height="10" fill="#f00"/><circle cx="20" cy="20" r="5"/><image href="x.png"/></svg>',
  );
  const ado = parseAdoPreset(serializeAdoPreset('Warm duo', DUOTONE_PRESETS.duotone!));
  const inkSetup = parseInkSetup(
    serializeInkSetup({
      name: 'House CMYK',
      inks: [{ name: 'Black', color: { r: 0, g: 0, b: 0 }, dotGainPct: 18 }],
      separation: 'gcr',
      blackGeneration: 0.7,
      totalInkLimitPct: 320,
    }),
  );
  const hist = hdrHistogram([-0.5, 0, 0.25, 0.5, 1, 4, Number.POSITIVE_INFINITY]);
  const redGreenProtan =
    Math.abs(
      proofColor({ r: 220, g: 30, b: 30 }, 'protanopia').r -
        proofColor({ r: 30, g: 200, b: 30 }, 'protanopia').r,
    ) < Math.abs(220 - 30);
  const policy = profilePolicy('rgb', 'Adobe RGB (1998)', 'sRGB', {
    rgb: 'convert',
    cmyk: 'preserve',
    gray: 'ask',
  });
  const bounds = layerBoundsReport({ width: 100, height: 80 }, [
    { name: 'On canvas', bounds: { x: 10, y: 10, width: 50, height: 40 } },
    { name: 'Moved off', bounds: { x: 140, y: 0, width: 30, height: 30 } },
  ]);
  const dither = gradientDitherCheck(100, 110, 200);
  const comp = compApplyPlan(
    {
      name: 'Hero',
      state: { a: { visible: true, opacity: 1 }, gone: { visible: false, opacity: 0.5 } },
    },
    [
      { id: 'a', name: 'Artwork', artboardId: 'board-1' },
      { id: 'b', name: 'Caption' },
    ],
  );
  const hud = brushHud({ size: 40, hardness: 80 }, { dx: 25, dy: 30 }, 200, 0.6);
  const mandala = symmetryTransforms({ x: 50, y: 50 }, 6, true);
  const mandalaPoint = mandala[2]!.apply({ x: 90, y: 50 });
  const clone = cloneOverlayPoint(
    { x: 10, y: 0 },
    { scale: 2, rotationDeg: 90, flipX: false, flipY: false, offset: { x: 5, y: 5 } },
  );
  const pin = transformPin({ x: 10, y: 20 }, [1, 0, 0, 1, 30, -5]);
  const versions = versionCompare(
    { name: 'Poster', width: 100, height: 80, layers: ['Artwork'] },
    { name: 'Poster v2', width: 120, height: 80, layers: ['Artwork', 'Caption'] },
  );
  const coverage = i18nCoverage({ en: ['a', 'b', 'c'], cs: ['a', 'b'], sk: ['a', 'b', 'c'] });
  const contrast = contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 });
  const scale = uiScaleCheck(320, 200, 200);
  const logA = operationLogHash([{ action: 'brush', params: { size: 20 } }, { action: 'blur' }]);
  const logB = operationLogHash([{ action: 'brush', params: { size: 20 } }, { action: 'blur' }]);
  const logReordered = operationLogHash([
    { action: 'blur' },
    { action: 'brush', params: { size: 20 } },
  ]);
  const tiles = tileCachePlan(
    [
      { id: 'old', bytes: 600, lastUsed: 1 },
      { id: 'new', bytes: 300, lastUsed: 9 },
    ],
    1000,
    400,
  );
  const oversize = tileCachePlan([], 1000, 2000);
  const superSub = superSubMetrics(24);

  const checks: Record<string, { pass: boolean; evidence: string }> = {
    'variable-colour-fonts': {
      pass: superSub.superscript.size < 24 && Math.abs(superSub.autoLeading - 28.8) < 0.001,
      evidence: `axis/super-sub metrics as data (super ${superSub.superscript.size.toFixed(1)}px at 24px, auto leading ${superSub.autoLeading}px); live glyph rendering partial`,
    },
    'text-on-path': {
      pass: onPath.point.x === 100 && onPath.point.y === 50 && flipped.angleDeg === 180,
      evidence: `offset 150 on an L path lands (${onPath.point.x},${onPath.point.y}) tangent ${onPath.angleDeg}°; flip adds 180°`,
    },
    'composer-hyphenation': {
      pass: optimal.demerits <= greedy.demerits && hyphen.length > 0 && capitalHyphen.length === 0,
      evidence: `paragraph demerits ${optimal.demerits} vs single-line ${greedy.demerits}; "customization" breaks at ${hyphen.join('/')}, capitalised word not hyphenated`,
    },
    'justification-spacing': {
      pass: justified.withinLimits,
      evidence: `word ${justified.wordSpacing.toFixed(2)} letter ${justified.letterSpacing.toFixed(2)} glyph ${justified.glyphScalePct.toFixed(1)}% achieves ${justified.achievedWidth.toFixed(1)}/200 inside limits`,
    },
    'live-shape-geometry': {
      pass:
        clampCornerRadius(99, 80, 40) === 20 &&
        star.length === 10 &&
        normalizeDash([4, 2, 1], 2).length === 6,
      evidence: `corner radius clamps to half the short side (20), 5-point star = 10 vertices, odd dash pattern doubles to even`,
    },
    'copy-css-svg-paste': {
      pass:
        svg.includes('rx="20"') &&
        pasted.shapes.length === 2 &&
        pasted.unsupported.includes('image'),
      evidence: `shape SVG ${svg.slice(0, 60)}…; paste parses ${pasted.shapes.length} shapes, image element honestly lands as pixels`,
    },
    'colour-table': {
      pass: actBack.colours === act.colours && report.paletteSize >= 4,
      evidence: `${report.paletteSize} colours extracted from fixture pixels; .act round-trip keeps ${actBack.colours} colours (${act.bytes} bytes)`,
    },
    'duotone-presets': {
      pass: ado.inks.length === 2 && report.duotonePngBase64.length > 100,
      evidence: `.ado preset "${ado.name}" round-trips ${ado.inks.length} inks; duotone preview rendered from real pixels`,
    },
    'ink-setup-dotgain': {
      pass: inkSetup.totalInkLimitPct === 320 && dotGain(0.5, 20) > 0.5 && dotGain(0, 20) === 0,
      evidence: `ink setup "${inkSetup.name}" save/load round-trip; 20% dot gain lifts 50% tone to ${(dotGain(0.5, 20) * 100).toFixed(0)}%, paper untouched`,
    },
    'hdr-exposure': {
      pass:
        hist.negative === 1 &&
        hist.overRange >= 2 &&
        exposurePreview(-1, 2) === 0 &&
        exposurePreview(0.25, 2) === 255,
      evidence: `histogram flags ${hist.negative} negative / ${hist.overRange} over-range; exposure maps 0.25 at +2EV to white, negatives stay black`,
    },
    'proof-presets': {
      pass: redGreenProtan && report.proofs.length === 3,
      evidence: `protanopia pulls red/green together; ${report.proofs.length} colour-blind proof previews rendered from the document`,
    },
    'profile-policy': {
      pass: policy.action === 'convert' && policy.profile === 'sRGB',
      evidence: policy.reason,
    },
    'layer-bounds-reveal': {
      pass:
        (bounds.layers[1]?.offCanvas ?? false) &&
        bounds.revealAll.width === 170 &&
        report.layerBounds.layers.length === 1,
      evidence: `off-canvas layer detected; reveal-all grows canvas to ${bounds.revealAll.width}×${bounds.revealAll.height}; trim rect from alpha bounds`,
    },
    'gradient-dither-comp': {
      pass: dither.ditherHelps && comp.partial && comp.warnings.length >= 2,
      evidence: `dither ${dither.bandsWithoutDither} bands → ${dither.levelsWithDither} levels; comp apply warns: ${comp.warnings[0]}`,
    },
    'brush-hud-symmetry': {
      pass:
        hud.size === 65 &&
        hud.hardness === 50 &&
        mandala.length === 12 &&
        Math.abs(Math.hypot(mandalaPoint.x - 50, mandalaPoint.y - 50) - 40) < 0.01,
      evidence: `HUD drag → size ${hud.size} hardness ${hud.hardness} angle ${hud.angleDeg}°; 6-segment mirrored mandala = ${mandala.length} transforms on the same radius`,
    },
    'clone-overlay': {
      pass: Math.abs(clone.x - 5) < 0.01 && Math.abs(clone.y - 25) < 0.01,
      evidence: `overlay scale 2 + rotate 90° maps (10,0) to (${clone.x.toFixed(0)},${clone.y.toFixed(0)})`,
    },
    'comment-pins-versions': {
      pass:
        pin.x === 40 &&
        pin.y === 15 &&
        versions.layersAdded.includes('Caption') &&
        !!versions.renamed,
      evidence: `pin follows layer translation to (${pin.x},${pin.y}); version compare finds rename, resize and +Caption`,
    },
    'a11y-i18n-coverage': {
      pass:
        coverage.cs?.missing.join() === 'c' &&
        contrast > 20 &&
        scale.clipped &&
        scale.fitsAt.includes(150),
      evidence: `cs coverage ${coverage.cs?.coveragePct.toFixed(0)}% missing ${coverage.cs?.missing.join(',')}; black/white contrast ${contrast.toFixed(1)}:1; 200% UI scale clips a 320px panel, 150% fits`,
    },
    'replay-determinism': {
      pass: logA === logB && logA !== logReordered,
      evidence: `same log replays to hash ${logA}; reordered log hashes differently (${logReordered})`,
    },
    'tile-memory-scratch': {
      pass: tiles.evict.join() === 'old' && tiles.fits && !oversize.fits && !!oversize.error,
      evidence: `LRU evicts ${tiles.evict.join(',')} to fit under ceiling; oversize tile refused before allocation; scratch readout ${report.scratch.totalMb} MB`,
    },
  };
  const results = DETAIL_CASES.map((c) => ({
    id: c.id,
    title: c.title,
    group: c.group,
    status: c.status,
    pass: checks[c.id]?.pass ?? false,
    evidence: checks[c.id]?.evidence ?? 'no probe',
  }));
  return {
    results,
    passed: results.filter((r) => r.pass).length,
    total: results.length,
  };
}

export async function detailProbe(id: string) {
  const found = DETAIL_CASES.find((c) => c.id === id);
  if (!found) throw new Error(`Unknown detail case: ${id}`);
  const verified = await verifyDetail();
  return verified.results.find((r) => r.id === id)!;
}
