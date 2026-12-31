/**
 * Image slice 31 (§46): server layers engine — live document stack
 * report, blend preview over the real composite, deterministic
 * verification probes per catalogue case.
 * Pure rules live in plugins/image/functions/image-layers.ts.
 */

import {
  applyKnockout,
  blendIfFactor,
  blendRgb,
  compositeRgba,
  evaluateStack,
  flattenStack,
  LAYER_BLEND_MODES,
  type LayerBlendMode,
  makeRgba,
  maxChannelDiff,
  type RgbaImage,
  rgbaStats,
  type StackLayer,
} from '@dockflow/plugin-image/functions/image-layers';
import sharp from 'sharp';
import { compositeRaw, type ImageDocument } from './image-core';

function rawToRgba(raw: { data: Buffer; width: number; height: number }): RgbaImage {
  const data = new Float32Array(raw.width * raw.height * 4);
  for (let i = 0; i < data.length; i++) data[i] = raw.data[i]! / 255;
  return { width: raw.width, height: raw.height, data };
}

async function rgbaPng(image: RgbaImage): Promise<string> {
  const bytes = new Uint8Array(image.data.length);
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = Math.round(Math.max(0, Math.min(1, image.data[i]!)) * 255);
  const png = await sharp(Buffer.from(bytes), {
    raw: { width: image.width, height: image.height, channels: 4 },
  })
    .png()
    .toBuffer();
  return png.toString('base64');
}

export async function layersReport(doc: ImageDocument) {
  const composite = rawToRgba(await compositeRaw(doc));
  const kinds: Record<string, number> = {};
  const modes: Record<string, number> = {};
  for (const layer of doc.layers) {
    kinds[layer.kind ?? 'raster'] = (kinds[layer.kind ?? 'raster'] ?? 0) + 1;
    modes[layer.blendMode] = (modes[layer.blendMode] ?? 0) + 1;
  }
  return {
    width: doc.width,
    height: doc.height,
    layers: doc.layers.length,
    visible: doc.layers.filter((l) => l.visible).length,
    clipped: doc.layers.filter((l) => l.clipped).length,
    grouped: doc.layers.filter((l) => l.groupId).length,
    groups: [...new Set(doc.layers.map((l) => l.groupId).filter(Boolean))].length,
    masked: doc.layers.filter((l) => l.maskPngBase64).length,
    kinds,
    blendModes: modes,
    stack: doc.layers.map((l) => ({
      name: l.name,
      kind: l.kind ?? 'raster',
      visible: l.visible,
      opacity: l.opacity,
      fillOpacity: l.fillOpacity ?? 1,
      blendMode: l.blendMode,
      clipped: Boolean(l.clipped),
      group: l.groupName ?? null,
    })),
    composite: rgbaStats(composite),
  };
}

/** Re-blend a solid colour layer over the real composite; preview. */
export async function blendPreview(
  doc: ImageDocument,
  input: { mode: LayerBlendMode; opacity: number; color: { r: number; g: number; b: number } },
) {
  const backdrop = rawToRgba(await compositeRaw(doc));
  const top = makeRgba(doc.width, doc.height, [
    input.color.r / 255,
    input.color.g / 255,
    input.color.b / 255,
    1,
  ]);
  const before = rgbaStats(backdrop);
  compositeRgba(backdrop, top, { mode: input.mode, opacity: input.opacity });
  return {
    mode: input.mode,
    before,
    after: rgbaStats(backdrop),
    previewPngBase64: await rgbaPng(backdrop),
  };
}

const solid = (w: number, h: number, c: [number, number, number, number]) => makeRgba(w, h, c);
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

interface ProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}

function probeBlendModes(): ProbeResult {
  const dst: [number, number, number] = [0.25, 0.5, 0.75];
  const src: [number, number, number] = [0.8, 0.4, 0.2];
  const checks: [LayerBlendMode, [number, number, number]][] = [
    ['multiply', [0.2, 0.2, 0.15]],
    ['screen', [0.85, 0.7, 0.8]],
    ['darken', [0.25, 0.4, 0.2]],
    ['lighten', [0.8, 0.5, 0.75]],
    ['difference', [0.55, 0.1, 0.55]],
    ['exclusion', [0.65, 0.5, 0.65]],
    ['linear-burn', [0.05, 0, 0]],
    ['linear-dodge', [1, 0.9, 0.95]],
    ['subtract', [0, 0.1, 0.55]],
  ];
  const pass =
    LAYER_BLEND_MODES.length === 29 &&
    checks.every(([mode, expected]) =>
      blendRgb(mode, dst, src).every((v, c) => near(v, expected[c]!, 1e-9)),
    ) &&
    blendRgb('normal', dst, src).every((v, c) => near(v, src[c]!)) &&
    blendRgb('overlay', [0.5, 0.5, 0.5], src).every((v, c) => near(v, src[c]!, 1e-9));
  return {
    id: 'blend-modes',
    pass,
    evidence: `${LAYER_BLEND_MODES.length} modes, spot values exact`,
  };
}

function probePorterDuff(): ProbeResult {
  const dst = solid(2, 1, [1, 0, 0, 0.5]);
  compositeRgba(dst, solid(2, 1, [0, 0, 1, 0.5]));
  const empty = compositeRgba(solid(1, 1, [0, 0, 0, 0]), solid(1, 1, [1, 1, 1, 0]));
  const pass =
    near(dst.data[3]!, 0.75) &&
    near(dst.data[0]!, 1 / 3, 1e-6) &&
    near(dst.data[2]!, 2 / 3, 1e-6) &&
    empty.data[3] === 0;
  return {
    id: 'porter-duff',
    pass,
    evidence: `alpha ${dst.data[3]} r ${dst.data[0]?.toFixed(3)} b ${dst.data[2]?.toFixed(3)}`,
  };
}

function probeOpacityFill(): ProbeResult {
  // Content at fill 0 vanishes; a style layer at layer opacity remains.
  const backdrop = solid(1, 1, [1, 1, 1, 1]);
  compositeRgba(backdrop, solid(1, 1, [0, 0, 0, 1]), { opacity: 1, fillOpacity: 0 });
  const contentGone = near(backdrop.data[0]!, 1);
  compositeRgba(backdrop, solid(1, 1, [0, 0, 0, 1]), { opacity: 0.5, fillOpacity: 1 });
  const styleShown = near(backdrop.data[0]!, 0.5);
  return {
    id: 'opacity-fill',
    pass: contentGone && styleShown,
    evidence: 'fill 0 hides content, opacity 0.5 style shows',
  };
}

function probeDissolveBehindClear(): ProbeResult {
  const dst = solid(20, 20, [1, 1, 1, 1]);
  compositeRgba(dst, solid(20, 20, [0, 0, 0, 1]), { mode: 'dissolve', opacity: 0.5 });
  const stats = rgbaStats(dst);
  const dissolved = stats.meanColour[0] > 0.35 && stats.meanColour[0] < 0.65;
  const behind = solid(1, 1, [1, 0, 0, 0.5]);
  compositeRgba(behind, solid(1, 1, [0, 0, 1, 1]), { mode: 'behind' });
  const clear = solid(1, 1, [1, 0, 0, 1]);
  compositeRgba(clear, solid(1, 1, [0, 0, 0, 0.5]), { mode: 'clear' });
  const pass =
    dissolved &&
    near(behind.data[3]!, 1) &&
    near(behind.data[0]!, 0.5) &&
    near(clear.data[3]!, 0.5) &&
    near(clear.data[0]!, 1);
  return {
    id: 'dissolve-behind-clear',
    pass,
    evidence: `dissolve mean ${stats.meanColour[0].toFixed(2)}`,
  };
}

function halfMaskLayer(id: string, colour: [number, number, number, number]): StackLayer {
  const image = makeRgba(10, 10);
  for (let y = 0; y < 10; y++) for (let x = 0; x < 5; x++) image.data.set(colour, (y * 10 + x) * 4);
  return { id, image };
}

function probeClipping(): ProbeResult {
  const base = halfMaskLayer('base', [1, 0, 0, 1]);
  const clipped: StackLayer = { id: 'clip', image: solid(10, 10, [0, 0, 1, 1]), clipped: true };
  const chain: StackLayer = { id: 'clip2', image: solid(10, 10, [0, 1, 0, 0.5]), clipped: true };
  const out = evaluateStack(10, 10, [base, clipped, chain]);
  const left = (0 * 10 + 2) * 4;
  const right = (0 * 10 + 7) * 4;
  const pass = out.data[right + 3] === 0 && out.data[left + 1]! > 0.4 && out.data[left + 2]! > 0.4;
  return { id: 'clipping', pass, evidence: 'chain confined to base half, right transparent' };
}

function probeGroups(): ProbeResult {
  const backdrop: StackLayer = { id: 'bg', image: solid(4, 4, [0.5, 0.5, 0.5, 1]) };
  const member: StackLayer = {
    id: 'm',
    image: solid(4, 4, [0.8, 0.8, 0.8, 0.5]),
    mode: 'multiply',
    groupId: 'g',
  };
  const passThrough = evaluateStack(4, 4, [backdrop, member], [{ id: 'g', passThrough: true }]);
  const isolated = evaluateStack(
    4,
    4,
    [backdrop, member],
    [{ id: 'g', passThrough: false, mode: 'normal' }],
  );
  // Pass-through multiply darkens backdrop; isolated white at 0.5 alpha lightens.
  const pass = passThrough.data[0]! < 0.5 && isolated.data[0]! > 0.5;
  return {
    id: 'groups',
    pass,
    evidence: `pass-through ${passThrough.data[0]?.toFixed(3)} isolated ${isolated.data[0]?.toFixed(3)}`,
  };
}

function probeAdjustmentScope(): ProbeResult {
  const invert = (image: RgbaImage) => {
    for (let i = 0; i < image.data.length; i += 4)
      for (let c = 0; c < 3; c++) image.data[i + c] = 1 - image.data[i + c]!;
    return image;
  };
  const base = halfMaskLayer('base', [0.25, 0.25, 0.25, 1]);
  const bg: StackLayer = { id: 'bg', image: solid(10, 10, [0.25, 0.25, 0.25, 1]) };
  const clippedAdj: StackLayer = {
    id: 'adj',
    image: solid(10, 10, [0, 0, 0, 0]),
    kind: 'adjustment',
    adjust: invert,
    clipped: true,
  };
  const out = evaluateStack(10, 10, [bg, base, clippedAdj]);
  const left = 2 * 4;
  const right = 7 * 4;
  const pass = near(out.data[left]!, 0.75) && near(out.data[right]!, 0.25);
  return { id: 'adjustment-scope', pass, evidence: 'clipped invert hits base half only' };
}

function probeMergeFlatten(): ProbeResult {
  const layers: StackLayer[] = [
    { id: 'a', image: solid(6, 6, [0.8, 0.2, 0.2, 0.9]) },
    { id: 'b', image: solid(6, 6, [0.2, 0.2, 0.9, 0.6]), mode: 'screen' },
    { id: 'c', image: solid(6, 6, [0.1, 0.9, 0.1, 0.4]), mode: 'overlay', opacity: 0.7 },
  ];
  const merged = evaluateStack(6, 6, layers);
  const remerged = evaluateStack(6, 6, [{ id: 'merged', image: merged }]);
  const flat = flattenStack(6, 6, layers);
  const pass = maxChannelDiff(merged, remerged) < 1e-9 && rgbaStats(flat).opaqueFraction === 1;
  return { id: 'merge-flatten', pass, evidence: `diff ${maxChannelDiff(merged, remerged)}` };
}

function probeBlendIf(): ProbeResult {
  const src = makeRgba(4, 1);
  [0, 0.33, 0.66, 1].forEach((v, x) => {
    src.data.set([v, v, v, 1], x * 4);
  });
  const dst = solid(4, 1, [0.5, 0.5, 0.5, 1]);
  const factor = blendIfFactor(
    src,
    dst,
    { low: 0.2, lowFeather: 0.4, highFeather: 0.6, high: 0.8 },
    null,
  );
  const pass =
    factor[0] === 0 && factor[3] === 0 && factor[1]! > 0 && factor[1]! < 1 && factor[2]! > 0;
  return {
    id: 'blend-if',
    pass,
    evidence: `factors ${[...factor].map((f) => f.toFixed(2)).join('/')}`,
  };
}

function probeChannels(): ProbeResult {
  const dst = solid(1, 1, [0.2, 0.4, 0.6, 1]);
  compositeRgba(dst, solid(1, 1, [1, 1, 1, 1]), { channels: [true, false, false] });
  const pass = near(dst.data[0]!, 1) && near(dst.data[1]!, 0.4) && near(dst.data[2]!, 0.6);
  return { id: 'channel-restrictions', pass, evidence: 'only R written, G/B exact' };
}

function probeKnockout(): ProbeResult {
  const backdrop = solid(4, 4, [1, 0, 0, 1]);
  applyKnockout(backdrop, halfMaskLayer('k', [0, 0, 0, 1]).image);
  const pass = backdrop.data[2 * 4 + 3] === 0 && backdrop.data[7 * 4 + 3] === 1;
  return { id: 'knockout', pass, evidence: 'covered half punched to transparent' };
}

function probeStackReport(): ProbeResult {
  const layers: StackLayer[] = [
    { id: 'a', image: solid(4, 4, [1, 1, 1, 1]) },
    { id: 'b', image: solid(4, 4, [0, 0, 0, 0.5]), clipped: true, groupId: 'g' },
  ];
  const stats = rgbaStats(evaluateStack(4, 4, layers, [{ id: 'g', passThrough: true }]));
  const pass = stats.coverage === 1 && near(stats.meanColour[0], 0.5);
  return {
    id: 'stack-report',
    pass,
    evidence: `coverage ${stats.coverage} mean ${stats.meanColour[0]}`,
  };
}

const PROBES: Record<string, () => ProbeResult> = {
  'blend-modes': probeBlendModes,
  'porter-duff': probePorterDuff,
  'opacity-fill': probeOpacityFill,
  'dissolve-behind-clear': probeDissolveBehindClear,
  clipping: probeClipping,
  groups: probeGroups,
  'adjustment-scope': probeAdjustmentScope,
  'merge-flatten': probeMergeFlatten,
  'blend-if': probeBlendIf,
  'channel-restrictions': probeChannels,
  knockout: probeKnockout,
  'stack-report': probeStackReport,
};

export function layersProbe(id: string): ProbeResult {
  const probe = PROBES[id];
  if (!probe) throw new Error(`unknown layers case ${id}`);
  return probe();
}

export function verifyLayers() {
  const results = Object.values(PROBES).map((probe) => probe());
  return {
    passed: results.filter((r) => r.pass).length,
    total: results.length,
    results,
  };
}
