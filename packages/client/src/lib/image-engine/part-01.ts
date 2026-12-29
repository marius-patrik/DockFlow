export const ENGINE_VERSION = 'dockflow-image-engine/15';
export const TILE_SIZE = 256;
/** PSB limits: 300,000 px per side. PSD is 30,000. */
export const PSB_MAX_SIDE = 300_000;
export const PSD_MAX_SIDE = 30_000;

export const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

// ---------------------------------------------------------------- §27 tiles

export interface TileRect {
  tx: number;
  ty: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function tileGrid(width: number, height: number, tileSize = TILE_SIZE) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const cols = Math.ceil(w / tileSize);
  const rows = Math.ceil(h / tileSize);
  return { tileSize, cols, rows, count: cols * rows, width: w, height: h };
}

export function tileRect(
  width: number,
  height: number,
  tx: number,
  ty: number,
  tileSize = TILE_SIZE,
): TileRect | null {
  const grid = tileGrid(width, height, tileSize);
  if (tx < 0 || ty < 0 || tx >= grid.cols || ty >= grid.rows) return null;
  const x = tx * tileSize;
  const y = ty * tileSize;
  return {
    tx,
    ty,
    x,
    y,
    width: Math.min(tileSize, grid.width - x),
    height: Math.min(tileSize, grid.height - y),
  };
}

/** Tiles intersecting a dirty rectangle (clamped to the canvas). */
export function tilesForRect(
  width: number,
  height: number,
  rect: { x: number; y: number; width: number; height: number },
  tileSize = TILE_SIZE,
): TileRect[] {
  const grid = tileGrid(width, height, tileSize);
  const x0 = clamp(Math.floor(rect.x / tileSize), 0, grid.cols - 1);
  const y0 = clamp(Math.floor(rect.y / tileSize), 0, grid.rows - 1);
  const x1 = clamp(Math.floor((rect.x + Math.max(1, rect.width) - 1) / tileSize), 0, grid.cols - 1);
  const y1 = clamp(
    Math.floor((rect.y + Math.max(1, rect.height) - 1) / tileSize),
    0,
    grid.rows - 1,
  );
  const out: TileRect[] = [];
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++) {
      const t = tileRect(width, height, tx, ty, tileSize);
      if (t) out.push(t);
    }
  return out;
}

export interface MipLevel {
  level: number;
  width: number;
  height: number;
  scale: number;
  tiles: number;
  bytesRgba8: number;
}

/** Mip pyramid down to 1×1 (each level halves, rounding up). */
export function mipLevels(width: number, height: number, tileSize = TILE_SIZE): MipLevel[] {
  const levels: MipLevel[] = [];
  let w = Math.max(1, Math.round(width));
  let h = Math.max(1, Math.round(height));
  for (let level = 0; level < 32; level++) {
    levels.push({
      level,
      width: w,
      height: h,
      scale: w / Math.max(1, Math.round(width)),
      tiles: tileGrid(w, h, tileSize).count,
      bytesRgba8: w * h * 4,
    });
    if (w === 1 && h === 1) break;
    w = Math.max(1, Math.ceil(w / 2));
    h = Math.max(1, Math.ceil(h / 2));
  }
  return levels;
}

/** Best mip level for a display zoom (1 = 100%): the smallest level
 * still at or above the display resolution. */
export function mipForZoom(width: number, height: number, zoom: number): MipLevel {
  const levels = mipLevels(width, height);
  const z = clamp(zoom, 0.001, 64);
  let best = levels[0]!;
  for (const level of levels) {
    if (level.scale >= z) best = level;
    else break;
  }
  return best;
}

export function validateCanvasSize(width: number, height: number) {
  const w = Math.round(width);
  const h = Math.round(height);
  const errors: string[] = [];
  if (!(w >= 1) || !(h >= 1)) errors.push('Canvas must be at least 1×1 px.');
  if (w > PSB_MAX_SIDE || h > PSB_MAX_SIDE)
    errors.push(
      `Canvas exceeds the PSB limit of ${PSB_MAX_SIDE.toLocaleString('en-GB')} px per side.`,
    );
  return {
    ok: errors.length === 0,
    width: w,
    height: h,
    format: w > PSD_MAX_SIDE || h > PSD_MAX_SIDE ? ('psb' as const) : ('psd' as const),
    megapixels: Math.round(((w * h) / 1_000_000) * 100) / 100,
    bytesRgba8: Math.max(0, w) * Math.max(0, h) * 4,
    errors,
  };
}

export interface LayerBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Layer bounds may extend beyond the canvas; report the overflow and
 * the on-canvas intersection (Photoshop keeps off-canvas pixels). */
export function layerBoundsReport(canvas: { width: number; height: number }, bounds: LayerBounds) {
  const x0 = Math.max(0, bounds.x);
  const y0 = Math.max(0, bounds.y);
  const x1 = Math.min(canvas.width, bounds.x + bounds.width);
  const y1 = Math.min(canvas.height, bounds.y + bounds.height);
  const onCanvas = x1 > x0 && y1 > y0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;
  return {
    bounds,
    beyondCanvas:
      bounds.x < 0 ||
      bounds.y < 0 ||
      bounds.x + bounds.width > canvas.width ||
      bounds.y + bounds.height > canvas.height,
    overflow: {
      left: Math.max(0, -bounds.x),
      top: Math.max(0, -bounds.y),
      right: Math.max(0, bounds.x + bounds.width - canvas.width),
      bottom: Math.max(0, bounds.y + bounds.height - canvas.height),
    },
    onCanvas,
    fullyOffCanvas: onCanvas === null,
  };
}

// ------------------------------------------------------- §27 colour pipeline

export type BitDepthPath = 8 | 16 | 32;

export function precisionPath(bitDepth: number) {
  const depth: BitDepthPath = bitDepth >= 32 ? 32 : bitDepth >= 16 ? 16 : 8;
  return {
    bitDepth: depth,
    representation: depth === 32 ? 'float32-linear' : depth === 16 ? 'uint16' : 'uint8',
    maxValue: depth === 32 ? 1 : depth === 16 ? 65535 : 255,
    bytesPerChannel: depth / 8,
    bytesPerPixel: (depth / 8) * 4,
    /** Photoshop stores 16-bit as 15+1 bits internally; Dockflow keeps
     * full uint16 and says so. */
    note:
      depth === 16
        ? 'Full uint16 (Photoshop internally uses 15+1 bits).'
        : depth === 32
          ? 'Linear float32; display preview tone-mapped.'
          : 'uint8 sRGB-encoded working values.',
  };
}

export const srgbToLinear = (v: number) => {
  const c = clamp(v, 0, 1);
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export const linearToSrgb = (v: number) => {
  const c = clamp(v, 0, 1);
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
};

/**
 * Blend two sRGB-encoded channel values (0..1). With gamma-correct
 * blending the mix happens in linear light (Photoshop's "Blend RGB
 * Colors Using Gamma" colour setting); without it, values mix in the
 * encoded space. `gamma` is the working gamma (1.0 = linear).
 */
export function blendChannelGamma(
  backdrop: number,
  source: number,
  alpha: number,
  options: { gammaCorrect?: boolean; gamma?: number } = {},
): number {
  const a = clamp(alpha, 0, 1);
  if (!options.gammaCorrect) return backdrop * (1 - a) + source * a;
  const gamma = clamp(options.gamma ?? 2.2, 1, 3);
  const decode = gamma === 2.2 ? srgbToLinear : (v: number) => clamp(v, 0, 1) ** gamma;
  const encode = gamma === 2.2 ? linearToSrgb : (v: number) => clamp(v, 0, 1) ** (1 / gamma);
  return encode(decode(backdrop) * (1 - a) + decode(source) * a);
}

export const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Quantise a 0..1 value to `bits` with ordered (Bayer 4×4) dithering
 * at pixel (x,y) — depth reduction without banding. */
export function ditherQuantize(value: number, bits: number, x: number, y: number): number {
  const levels = 2 ** clamp(Math.round(bits), 1, 16) - 1;
  const threshold = (((BAYER4[Math.abs(y) % 4] ?? [])[Math.abs(x) % 4] ?? 0) + 0.5) / 16 - 0.5;
  const scaled = clamp(value, 0, 1) * levels + threshold;
  return clamp(Math.round(scaled), 0, levels) / levels;
}

/** Reduce an RGBA byte buffer to a lower bit depth with dithering. */
export function ditherBuffer(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  bits: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const px = i / 4;
    const x = px % width;
    const y = Math.floor(px / width);
    for (let c = 0; c < 3; c++)
      out[i + c] = Math.round(ditherQuantize((data[i + c] ?? 0) / 255, bits, x, y) * 255);
    out[i + 3] = data[i + 3] ?? 0;
  }
  return out;
}

// ------------------------------------------- §27 compositing order + audit

/** Photoshop order of operations, as implemented by the compositor. */
export const COMPOSITE_ORDER = [
  'layer pixels (smart-object / type / shape / frame render cache)',
  'smart filters (in stack order)',
  'layer mask + vector mask',
  'clipping to base layer alpha',
  'fill opacity (pixels only, styles unaffected)',
  'blend mode against backdrop',
  'layer opacity',
  'layer styles (shadow/glow/stroke/overlays/satin/bevel)',
  'adjustment layers apply to the composite below',
  'group pass-through blends children with backdrop; isolated group composites first',
  'proof / gamut / colour-blind simulation at display only',
] as const;

export interface StackLayerLike {
  name: string;
  kind?: string | undefined;
  visible: boolean;
  opacity: number;
  blendMode: string;
  clipped?: boolean | undefined;
  groupId?: string | null | undefined;
  maskPngBase64?: string | null | undefined;
  smartFilters?: unknown[] | undefined;
  adjustment?: unknown;
  fill?: unknown | undefined;
  smartSourcePngBase64?: string | undefined;
  rawSettings?: unknown;
}

/** Non-destructive audit: which layers stay re-editable and why. */
export function nonDestructiveAudit(layers: StackLayerLike[]) {
  const rows = layers.map((layer) => {
    const features: string[] = [];
    if (layer.kind === 'adjustment' || layer.adjustment) features.push('adjustment layer');
    if (layer.kind === 'fill' || layer.fill) features.push('fill layer');
    if (layer.kind === 'smart' || layer.smartSourcePngBase64) features.push('smart object');
    if (layer.kind === 'text') features.push('type layer');
    if (layer.kind === 'shape') features.push('shape layer');
    if (layer.kind === 'frame') features.push('frame layer');
    if (layer.kind === 'generative') features.push('generative layer');
    if (layer.maskPngBase64) features.push('layer mask');
    if ((layer.smartFilters?.length ?? 0) > 0)
      features.push(`${layer.smartFilters?.length} smart filter(s)`);
    if (layer.rawSettings) features.push('Camera Raw develop settings');
    if (layer.clipped) features.push('clipped');
    return {
      name: layer.name,
      kind: layer.kind ?? 'raster',
      reEditable: features.length > 0,
      features,
    };
  });
  return {
    layers: rows,
    reEditableCount: rows.filter((r) => r.reEditable).length,
    total: rows.length,
    fullyNonDestructive: rows.every((r) => r.reEditable),
  };
}

// ------------------------------------- §27 deterministic render + journal

/** FNV-1a 64-bit over bytes, hex. Same document + same operations =
 * same checksum on the versioned engine. */
export function renderChecksum(data: Uint8Array | Uint8ClampedArray): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < data.length; i++) {
    hash ^= BigInt(data[i] ?? 0);
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

export interface JournalEntry {
  seq: number;
  at: string;
  operation: string;
  /** Checksum of the document state after the operation. */
  checksum: string;
  consistent: boolean;
}

export function appendJournal(
  journal: JournalEntry[],
  operation: string,
  checksum: string,
  at = new Date().toISOString(),
  cap = 200,
): JournalEntry[] {
  const seq = (journal[journal.length - 1]?.seq ?? 0) + 1;
  return [...journal, { seq, at, operation, checksum, consistent: true }].slice(-cap);
}

/** Recovery: the last consistent journal entry to restore to; entries
 * after a torn (inconsistent) tail are discarded. */
export function journalRecovery(journal: JournalEntry[]) {
  let lastConsistent: JournalEntry | null = null;
  let discarded = 0;
  for (const entry of journal) {
    if (entry.consistent && lastConsistent !== null && entry.seq !== lastConsistent.seq + 1) {
      discarded += 1;
      continue;
    }
    if (entry.consistent) lastConsistent = entry;
    else discarded += 1;
  }
  return {
    recoverable: lastConsistent !== null,
    restoreTo: lastConsistent,
    discardedEntries: discarded,
    totalEntries: journal.length,
  };
}

// ------------------------------------------------- §27 background job queue

export type JobKind = 'save' | 'export' | 'render';
export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

export interface EngineJob {
  id: string;
  kind: JobKind;
  documentId: string;
  label: string;
  status: JobStatus;
  progress: number;
  createdAt: string;
  finishedAt?: string;
  error?: string | undefined;
  resultBytes?: number;
}

/** Pure queue transitions (the server holds the live queue). One
 * document's failed job never blocks another document's jobs. */
export function nextRunnableJob(jobs: EngineJob[]): EngineJob | null {
  if (jobs.some((j) => j.status === 'running')) return null;
  return jobs.find((j) => j.status === 'queued') ?? null;
}

export function jobSummary(jobs: EngineJob[]) {
  const byStatus = { queued: 0, running: 0, done: 0, failed: 0, cancelled: 0 } as Record<
    JobStatus,
    number
  >;
  for (const job of jobs) byStatus[job.status] += 1;
  return { total: jobs.length, byStatus, documents: [...new Set(jobs.map((j) => j.documentId))] };
}

// ---------------------------------------------------------------- §28 menus

export type MenuItemStatus = 'available' | 'status';
export interface MenuItem {
  id: string;
  label: string;
  shortcut?: string;
  status: MenuItemStatus;
  /** Dockflow procedure / panel action backing an available item. */
  backing?: string;
  note?: string;
}
export interface MenuGroup {
  menu: string;
  submenu?: string;
  items: MenuItem[];
}

export const item = (
  id: string,
  label: string,
  backing?: string,
  shortcut?: string,
  note?: string,
): MenuItem => ({
  id,
  label,
  status: backing ? 'available' : 'status',
  ...(backing ? { backing } : {}),
  ...(shortcut ? { shortcut } : {}),
  ...(note ? { note } : {}),
});
