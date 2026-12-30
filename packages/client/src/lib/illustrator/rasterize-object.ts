/**
 * Rasterize object command engine (parity §6/§17, PLAN row 40): the
 * Object > Rasterize dialog semantics — resolution, colour model,
 * background, anti-aliasing and clipping-mask options resolved into an
 * exact render plan (output bounds, pixel size, channels, byte size)
 * before any pixels are produced. Pure, shared client/server; the
 * canvas/server renderer consumes the plan and hands the rendered
 * image back to `applyRasterize`, which swaps the selection for one
 * embedded image node in place. Nothing here fabricates pixels:
 * applying without a rendered image refuses by name, and every
 * degenerate request (empty/unknown/locked selection, zero-area
 * artwork, out-of-range resolution, bitmap over transparency, a plan
 * over the pixel cap) refuses by name instead of silently clamping.
 */
import {
  defaultAppearance,
  newId,
  nodeBounds,
  type VectorDocument,
  type VectorNode,
} from './model';

export type RasterizeColorModel = 'rgb' | 'cmyk' | 'grayscale' | 'bitmap';
export type RasterizeBackground = 'transparent' | 'white' | 'black';
export type RasterizeAntiAlias = 'none' | 'art' | 'type';

export interface RasterizeOptions {
  /** Output resolution in pixels per inch (document units are points). */
  resolutionPpi: number;
  colorModel: RasterizeColorModel;
  background: RasterizeBackground;
  antiAlias: RasterizeAntiAlias;
  /** Extra margin around the artwork, in points. Default 0. */
  paddingPt?: number | undefined;
  /**
   * Illustrator's "Create clipping mask": the rendered image keeps the
   * selection's exact outline as a clip, recorded on the plan so the
   * renderer/applier pair can honour it. Default false.
   */
  createClippingMask?: boolean | undefined;
  /** Refuse plans larger than this many pixels. Default 100 megapixels. */
  maxPixels?: number | undefined;
}

export interface RasterizePreset {
  id: 'screen' | 'medium' | 'high';
  label: string;
  resolutionPpi: number;
}

/** The dialog's resolution presets (Screen / Medium / High). */
export const RASTERIZE_PRESETS: readonly RasterizePreset[] = [
  { id: 'screen', label: 'Screen (72 ppi)', resolutionPpi: 72 },
  { id: 'medium', label: 'Medium (150 ppi)', resolutionPpi: 150 },
  { id: 'high', label: 'High (300 ppi)', resolutionPpi: 300 },
];

export const RASTERIZE_MIN_PPI = 1;
export const RASTERIZE_MAX_PPI = 2400;
export const RASTERIZE_DEFAULT_MAX_PIXELS = 100_000_000;

export interface RasterizePlan {
  /** Selected top-level node ids, in document (stacking) order. */
  nodeIds: string[];
  /** Output rectangle in document points, padding included. */
  bounds: { x: number; y: number; width: number; height: number };
  resolutionPpi: number;
  /** Points-to-pixels factor (resolutionPpi / 72). */
  scale: number;
  pixelWidth: number;
  pixelHeight: number;
  colorModel: RasterizeColorModel;
  background: RasterizeBackground;
  antiAlias: RasterizeAntiAlias;
  createClippingMask: boolean;
  /** Colour channels, alpha included when the background is transparent. */
  channels: number;
  hasAlpha: boolean;
  /** Uncompressed size estimate: pixels × channels (bitmap packs 1bpp). */
  estimatedBytes: number;
  /** Non-fatal normalisations the dialog would surface, by name. */
  warnings: string[];
}

export type RasterizeRefusal =
  | 'no-selection'
  | 'unknown-node'
  | 'selection-locked'
  | 'empty-bounds'
  | 'invalid-resolution'
  | 'invalid-padding'
  | 'bitmap-transparent-background'
  | 'pixel-cap-exceeded'
  | 'rendered-image-required';

export type RasterizePlanResult =
  { ok: true; plan: RasterizePlan } | { ok: false; refusal: RasterizeRefusal; detail: string };

const COLOR_CHANNELS: Record<RasterizeColorModel, number> = {
  rgb: 3,
  cmyk: 4,
  grayscale: 1,
  bitmap: 1,
};

function refuse(refusal: RasterizeRefusal, detail: string): RasterizePlanResult {
  return { ok: false, refusal, detail };
}

/**
 * Resolve a Rasterize request against the document. Selection is
 * top-level nodes only (the dialog acts on the object selection);
 * bounds are preview bounds so visible strokes are not clipped.
 */
export function planRasterize(
  doc: VectorDocument,
  ids: readonly string[],
  options: RasterizeOptions,
): RasterizePlanResult {
  if (ids.length === 0) return refuse('no-selection', 'Select artwork to rasterize first.');
  const wanted = new Set(ids);
  const selected = doc.nodes.filter((node) => wanted.has(node.id));
  const missing = ids.filter((id) => !selected.some((node) => node.id === id));
  if (missing.length > 0) {
    return refuse('unknown-node', `Not top-level artwork: ${missing.join(', ')}`);
  }
  const locked = selected.filter((node) => node.locked);
  if (locked.length > 0) {
    return refuse(
      'selection-locked',
      `Locked artwork cannot be rasterized: ${locked.map((n) => n.name).join(', ')}`,
    );
  }
  const { resolutionPpi, colorModel, background } = options;
  if (
    !Number.isFinite(resolutionPpi) ||
    resolutionPpi < RASTERIZE_MIN_PPI ||
    resolutionPpi > RASTERIZE_MAX_PPI
  ) {
    return refuse(
      'invalid-resolution',
      `Resolution must be ${RASTERIZE_MIN_PPI}–${RASTERIZE_MAX_PPI} ppi, got ${resolutionPpi}.`,
    );
  }
  const paddingPt = options.paddingPt ?? 0;
  if (!Number.isFinite(paddingPt) || paddingPt < 0) {
    return refuse('invalid-padding', `Padding must be 0 or more points, got ${paddingPt}.`);
  }
  if (colorModel === 'bitmap' && background === 'transparent') {
    return refuse(
      'bitmap-transparent-background',
      'Bitmap (1-bit) output has no alpha channel; choose a white or black background.',
    );
  }
  const boxes = selected.map((node) => nodeBounds(node, 'preview'));
  // Round float dust from path flattening so exact sizes stay exact
  // (72pt at 72ppi is 72px, not 73).
  const round = (v: number) => Math.round(v * 1e6) / 1e6;
  const x = round(Math.min(...boxes.map((b) => b.x)) - paddingPt);
  const y = round(Math.min(...boxes.map((b) => b.y)) - paddingPt);
  const width = round(Math.max(...boxes.map((b) => b.x + b.width)) + paddingPt - x);
  const height = round(Math.max(...boxes.map((b) => b.y + b.height)) + paddingPt - y);
  if (!(width > 0) || !(height > 0)) {
    return refuse('empty-bounds', 'The selected artwork has no area to rasterize.');
  }
  const warnings: string[] = [];
  let antiAlias = options.antiAlias;
  if (colorModel === 'bitmap' && antiAlias !== 'none') {
    // 1-bit output cannot anti-alias; the dialog disables the control.
    antiAlias = 'none';
    warnings.push('bitmap-anti-alias-disabled');
  }
  if (selected.some((node) => !node.visible)) warnings.push('hidden-artwork-included');
  const scale = resolutionPpi / 72;
  const pixelWidth = Math.max(1, Math.ceil(width * scale - 1e-9));
  const pixelHeight = Math.max(1, Math.ceil(height * scale - 1e-9));
  const maxPixels = options.maxPixels ?? RASTERIZE_DEFAULT_MAX_PIXELS;
  if (pixelWidth * pixelHeight > maxPixels) {
    return refuse(
      'pixel-cap-exceeded',
      `${pixelWidth}×${pixelHeight}px exceeds the ${maxPixels}px cap; lower the resolution.`,
    );
  }
  const hasAlpha = background === 'transparent';
  const channels = COLOR_CHANNELS[colorModel] + (hasAlpha ? 1 : 0);
  const estimatedBytes =
    colorModel === 'bitmap'
      ? Math.ceil((pixelWidth * pixelHeight) / 8)
      : pixelWidth * pixelHeight * channels;
  return {
    ok: true,
    plan: {
      nodeIds: selected.map((node) => node.id),
      bounds: { x, y, width, height },
      resolutionPpi,
      scale,
      pixelWidth,
      pixelHeight,
      colorModel,
      background,
      antiAlias,
      createClippingMask: options.createClippingMask ?? false,
      channels,
      hasAlpha,
      estimatedBytes,
      warnings,
    },
  };
}

export type RasterizeApplyResult =
  | { ok: true; document: VectorDocument; imageId: string; plan: RasterizePlan }
  | { ok: false; refusal: RasterizeRefusal; detail: string };

/**
 * Commit a rasterize: the renderer supplies the rendered image (data
 * URL) for the plan; the selection is replaced by one embedded image
 * node at the plan bounds, inserted at the frontmost selected node's
 * stacking position and layer. Without rendered pixels this refuses —
 * a placeholder image would be silent data loss.
 */
export function applyRasterize(
  doc: VectorDocument,
  ids: readonly string[],
  options: RasterizeOptions,
  renderedSrc: string | undefined,
): RasterizeApplyResult {
  const planned = planRasterize(doc, ids, options);
  if (!planned.ok) return planned;
  if (!renderedSrc) {
    return {
      ok: false,
      refusal: 'rendered-image-required',
      detail: 'Render the plan first; rasterize never substitutes a placeholder image.',
    };
  }
  const { plan } = planned;
  const selectedIds = new Set(plan.nodeIds);
  const frontmost = doc.nodes.filter((node) => selectedIds.has(node.id)).at(-1) as VectorNode;
  const image: VectorNode = {
    kind: 'image',
    id: newId('image'),
    name:
      plan.nodeIds.length === 1
        ? `Rasterized ${frontmost.name}`
        : `Rasterized ${plan.nodeIds.length} objects`,
    x: plan.bounds.x,
    y: plan.bounds.y,
    width: plan.bounds.width,
    height: plan.bounds.height,
    src: renderedSrc,
    embedded: true,
    naturalWidth: plan.pixelWidth,
    naturalHeight: plan.pixelHeight,
    colorSpace: plan.colorModel,
    format: 'png',
    appearance: defaultAppearance(),
    visible: true,
    locked: false,
    ...(frontmost.layerId ? { layerId: frontmost.layerId } : {}),
  };
  const nodes: VectorNode[] = [];
  for (const node of doc.nodes) {
    if (!selectedIds.has(node.id)) {
      nodes.push(node);
    } else if (node.id === frontmost.id) {
      nodes.push(image);
    }
  }
  return { ok: true, document: { ...doc, nodes }, imageId: image.id, plan };
}
