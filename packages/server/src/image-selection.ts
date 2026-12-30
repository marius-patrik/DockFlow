/**
 * Image slice 30 (§45): server selection engine — live document
 * selection report, refine over the document's actual selection,
 * deterministic verification probes per catalogue case.
 * Pure rules live in plugins/image/functions/image-selection.ts.
 */

import {
  applyMaskDensity,
  calculateChannels,
  colourRangeMask,
  combineSelection,
  decontaminateColours,
  expandContractMask,
  featherMask,
  focusAreaMask,
  invertMask,
  type Mask,
  makeMask,
  marchingAntsContour,
  maskFromBytes,
  maskStats,
  maskToBytes,
  quickMaskOverlay,
  refineEdge,
  SELECTION_CASES,
  SKIN_TONE_SAMPLES,
  smoothMask,
} from '@dockflow/plugin-image/functions/image-selection';
import sharp from 'sharp';
import { compositeRaw, type ImageDocument, selectionMask } from './image-core';

function docMask(doc: ImageDocument): Mask {
  const alpha = selectionMask(doc);
  return {
    width: doc.width,
    height: doc.height,
    data: alpha ?? new Float32Array(doc.width * doc.height).fill(1),
  };
}

export function selectionReport(doc: ImageDocument) {
  const mask = docMask(doc);
  const contour = marchingAntsContour(mask);
  return {
    width: doc.width,
    height: doc.height,
    hasSelection: Boolean(doc.selection),
    kind: doc.selection?.kind ?? null,
    inverted: doc.selection?.inverted ?? false,
    feather: doc.selection?.feather ?? 0,
    stats: maskStats(mask),
    contourSegments: contour.length,
    contourLength: contour.length
      ? contour[contour.length - 1]!.phase +
        Math.hypot(
          contour[contour.length - 1]!.x2 - contour[contour.length - 1]!.x1,
          contour[contour.length - 1]!.y2 - contour[contour.length - 1]!.y1,
        )
      : 0,
    channelBytes: maskToBytes(mask).length,
  };
}

export interface RefineInput {
  radius: number;
  smartRadius: boolean;
  contrast: number;
  shiftEdge: number;
  feather: number;
}

/** Refine the document's actual selection; return stats + preview. */
export async function refineSelection(doc: ImageDocument, input: RefineInput) {
  const before = docMask(doc);
  const after = refineEdge(before, input);
  const bytes = maskToBytes(after);
  const rgba = new Uint8Array(after.width * after.height * 4);
  for (let i = 0; i < bytes.length; i++) {
    rgba[i * 4] = bytes[i]!;
    rgba[i * 4 + 1] = bytes[i]!;
    rgba[i * 4 + 2] = bytes[i]!;
    rgba[i * 4 + 3] = 255;
  }
  const png = await sharp(Buffer.from(rgba), {
    raw: { width: after.width, height: after.height, channels: 4 },
  })
    .png()
    .toBuffer();
  return {
    before: maskStats(before),
    after: maskStats(after),
    contourSegments: marchingAntsContour(after).length,
    previewPngBase64: png.toString('base64'),
  };
}

/** Colour-range + focus-area readouts over the real composite. */
export async function rangeReport(doc: ImageDocument) {
  const raw = await compositeRaw(doc);
  const rgba = new Uint8Array(raw.data);
  const skin = colourRangeMask(rgba, raw.width, raw.height, SKIN_TONE_SAMPLES, {
    fuzziness: 40,
  });
  const focus = focusAreaMask(rgba, raw.width, raw.height, { threshold: 0.2 });
  return {
    skinToneCoverage: maskStats(skin).coverage,
    focusCoverage: maskStats(focus).coverage,
  };
}

// --- Deterministic fixtures -------------------------------------------------

function rectMask(width: number, height: number, x: number, y: number, w: number, h: number) {
  const mask = makeMask(width, height);
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) mask.data[yy * width + xx] = 1;
  return mask;
}

function discRgba(width: number, height: number) {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const inside = Math.hypot(x - width / 2, y - height / 2) < width / 4;
      rgba[i * 4] = inside ? 220 : 30;
      rgba[i * 4 + 1] = inside ? 40 : 30;
      rgba[i * 4 + 2] = inside ? 40 : 200;
      rgba[i * 4 + 3] = 255;
    }
  return rgba;
}

const near = (a: number, b: number, eps = 0.02) => Math.abs(a - b) <= eps;

export function selectionProbe(id: string) {
  const entry = SELECTION_CASES.find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`unknown selection case ${id}`);
  const a = rectMask(20, 20, 2, 2, 10, 10);
  const b = rectMask(20, 20, 7, 7, 10, 10);
  let pass = false;
  let evidence = '';
  switch (id) {
    case 'selection-algebra': {
      const union = maskStats(combineSelection(a, b, 'add')).selectedPixels;
      const inter = maskStats(combineSelection(a, b, 'intersect')).selectedPixels;
      const sub = maskStats(combineSelection(a, b, 'subtract')).selectedPixels;
      const xor = maskStats(combineSelection(a, b, 'xor')).selectedPixels;
      pass = union === 175 && inter === 25 && sub === 75 && xor === 150;
      evidence = `union ${union}, intersect ${inter}, subtract ${sub}, xor ${xor} (expect 175/25/75/150)`;
      break;
    }
    case 'feather': {
      const feathered = featherMask(a, 4);
      const stats = maskStats(feathered);
      pass = stats.partialPixels > 0 && near(stats.coverage, 0.25, 0.03);
      evidence = `partial ${stats.partialPixels}px, coverage ${stats.coverage.toFixed(3)} vs hard 0.250`;
      break;
    }
    case 'expand-contract': {
      const grown = maskStats(expandContractMask(a, 2)).selectedPixels;
      const shrunk = maskStats(expandContractMask(a, -2)).selectedPixels;
      pass = grown === 196 && shrunk === 36;
      evidence = `expand 2px ${grown}px (expect 196), contract 2px ${shrunk}px (expect 36)`;
      break;
    }
    case 'smooth': {
      const spiky = rectMask(20, 20, 5, 5, 10, 10);
      spiky.data[4 * 20 + 10] = 1;
      const smoothed = smoothMask(spiky, 1);
      pass = smoothed.data[4 * 20 + 10] === 0 && maskStats(smoothed).selectedPixels >= 96;
      evidence = `spike removed, ${maskStats(smoothed).selectedPixels}px remain`;
      break;
    }
    case 'refine-edge': {
      const soft = featherMask(a, 6);
      const refined = refineEdge(soft, { radius: 4, smartRadius: true, contrast: 0.5 });
      const shifted = refineEdge(a, { radius: 0, shiftEdge: 2 });
      pass =
        maskStats(refined).partialPixels < maskStats(soft).partialPixels &&
        maskStats(shifted).selectedPixels === 196;
      evidence = `partial ${maskStats(soft).partialPixels}→${maskStats(refined).partialPixels}px, shift +2 = ${maskStats(shifted).selectedPixels}px`;
      break;
    }
    case 'decontaminate': {
      const mask = makeMask(1, 1, 0.5);
      const rgba = new Uint8Array([150, 100, 100, 255]);
      const fixed = decontaminateColours(rgba, mask, { r: 200, g: 0, b: 0 });
      pass = fixed[0] === 100 && fixed[1] === 200 && fixed[2] === 200;
      evidence = `observed 150,100,100 at 50% over red bg → fg ${fixed[0]},${fixed[1]},${fixed[2]} (expect 100,200,200)`;
      break;
    }
    case 'colour-range': {
      const rgba = discRgba(40, 40);
      const mask = colourRangeMask(rgba, 40, 40, [{ r: 220, g: 40, b: 40, x: 20, y: 20 }], {
        fuzziness: 30,
        localized: true,
        clusterRadius: 30,
      });
      const skin = colourRangeMask(rgba, 40, 40, SKIN_TONE_SAMPLES, { fuzziness: 10 });
      pass =
        mask.data[20 * 40 + 20]! > 0.9 && mask.data[0]! < 0.1 && maskStats(skin).coverage < 0.05;
      evidence = `centre ${mask.data[20 * 40 + 20]!.toFixed(2)}, corner ${mask.data[0]!.toFixed(2)}, skin coverage ${maskStats(skin).coverage.toFixed(3)}`;
      break;
    }
    case 'focus-area': {
      const rgba = discRgba(40, 40);
      const mask = focusAreaMask(rgba, 40, 40, { threshold: 0.2 });
      pass = maskStats(mask).coverage > 0.01 && maskStats(mask).coverage < 0.6;
      evidence = `in-focus coverage ${maskStats(mask).coverage.toFixed(3)} (edge band only)`;
      break;
    }
    case 'channel-calculations': {
      const half = makeMask(4, 4, 0.5);
      const multiplied = calculateChannels(half, half, { mode: 'multiply' });
      const screened = calculateChannels(half, half, { mode: 'screen' });
      const added = calculateChannels(half, half, { mode: 'add', scale: 2, offset: 0 });
      pass =
        near(multiplied.data[0]!, 0.25) &&
        near(screened.data[0]!, 0.75) &&
        near(added.data[0]!, 0.5);
      evidence = `0.5 multiply ${multiplied.data[0]!.toFixed(2)}, screen ${screened.data[0]!.toFixed(2)}, add/2 ${added.data[0]!.toFixed(2)}`;
      break;
    }
    case 'alpha-channel': {
      const bytes = maskToBytes(a);
      const restored = maskFromBytes(20, 20, bytes);
      const stats = maskStats(restored);
      pass =
        stats.selectedPixels === 100 && stats.bounds?.width === 10 && near(stats.centroid!.x, 6.5);
      evidence = `round-trip ${stats.selectedPixels}px, bounds ${stats.bounds?.width}x${stats.bounds?.height}, centroid ${stats.centroid?.x.toFixed(1)},${stats.centroid?.y.toFixed(1)}`;
      break;
    }
    case 'marching-ants': {
      const contour = marchingAntsContour(a);
      const inverted = marchingAntsContour(invertMask(a));
      pass = contour.length >= 36 && inverted.length >= 36;
      evidence = `rect contour ${contour.length} segments, inverted ${inverted.length}`;
      break;
    }
    case 'mask-density-quickmask': {
      const density = applyMaskDensity(a, 0.5);
      const rgba = new Uint8Array(20 * 20 * 4).fill(255);
      const overlay = quickMaskOverlay(rgba, a, {
        colour: { r: 255, g: 0, b: 0 },
        opacity: 0.5,
        indicate: 'masked-areas',
      });
      pass = near(density.data[0]!, 0.5) && density.data[5 * 20 + 5] === 1 && overlay[1] === 128;
      evidence = `density 50% outside ${density.data[0]!.toFixed(2)}, quick-mask green channel outside ${overlay[1]} (expect 128)`;
      break;
    }
    default:
      evidence = 'no probe';
  }
  return { id, title: entry.title, status: entry.status, pass, evidence };
}

export function verifySelection() {
  const results = SELECTION_CASES.map((entry) => selectionProbe(entry.id));
  return {
    total: results.length,
    passed: results.filter((result) => result.pass).length,
    results,
  };
}
