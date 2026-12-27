/**
 * Slice 15 pure logic: core engine (§27), menus (§28) and keyboard
 * shortcuts (§29).
 *
 * §27 — tile-based document model with mip pyramid, PSB canvas limits,
 * layer bounds beyond canvas, compositing order-of-operations spec,
 * colour pipeline (working-space / gamma-correct blending, 8/16/32-bit
 * precision paths, ordered dithering on depth reduction),
 * non-destructive stack audit, deterministic rendering checksum with a
 * versioned engine id, journaled operations with recovery to the last
 * consistent state, background save/export job queue with cancel, and
 * multi-document isolation reporting.
 *
 * §28 — the complete Photoshop menu command surface as data: every
 * File/Edit/Image/Layer/Type/Select/Filter/3D/View/Window/Help item
 * with a stable command id, its default shortcut where Photoshop has
 * one, and an honest status — `available` when a real Dockflow
 * procedure/panel action backs it, `status` when it is a stated
 * equivalent/status entry (Bridge, Digimarc, WIA, 3D workspace…).
 * Menu customisation (hide + colour, §22) applies over this catalogue.
 *
 * §29 — the default shortcut set as data: tools, file/edit, layers,
 * selections/paths, view, painting, type, adjustment dialogs, nudge
 * and function keys; rebindable, conflict detection against shell
 * bindings, macOS Cmd mapping, tool-group cycling, number-key
 * opacity/flow interpretation and blend-mode cycling/direct letters.
 *
 * No I/O here; the server renders tiles/mips and runs jobs.
 */

export const ENGINE_VERSION = 'dockflow-image-engine/15';
export const TILE_SIZE = 256;
/** PSB limits: 300,000 px per side. PSD is 30,000. */
export const PSB_MAX_SIDE = 300_000;
export const PSD_MAX_SIDE = 30_000;

const clamp = (v: number, lo: number, hi: number) =>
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
  let best = levels[0];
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

const srgbToLinear = (v: number) => {
  const c = clamp(v, 0, 1);
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const linearToSrgb = (v: number) => {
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

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Quantise a 0..1 value to `bits` with ordered (Bayer 4×4) dithering
 * at pixel (x,y) — depth reduction without banding. */
export function ditherQuantize(value: number, bits: number, x: number, y: number): number {
  const levels = 2 ** clamp(Math.round(bits), 1, 16) - 1;
  const threshold = (BAYER4[Math.abs(y) % 4][Math.abs(x) % 4] + 0.5) / 16 - 0.5;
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
      out[i + c] = Math.round(ditherQuantize(data[i + c] / 255, bits, x, y) * 255);
    out[i + 3] = data[i + 3];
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
    hash ^= BigInt(data[i]);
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

const item = (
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

/** The complete §28 command surface. Available = backed by a real
 * image.* procedure or panel action shipped in slices 1–15. */
export const MENU_CATALOGUE: MenuGroup[] = [
  {
    menu: 'File',
    items: [
      item('file.new', 'New…', 'image.create', 'Ctrl+N'),
      item('file.open', 'Open…', 'image.importFormat', 'Ctrl+O'),
      item('file.browse', 'Browse…', 'image.homeScreen'),
      item('file.open-smart', 'Open As Smart Object…', 'image.convertSmartObject'),
      item('file.open-recent', 'Open Recent', 'image.homeScreen'),
      item('file.close', 'Close', 'panel close document', 'Ctrl+W'),
      item('file.close-all', 'Close All', 'panel close all'),
      item(
        'file.bridge',
        'Close and Go to Bridge',
        undefined,
        undefined,
        'Bridge equivalent: home screen recents',
      ),
      item('file.save', 'Save', 'image state autosave', 'Ctrl+S'),
      item('file.save-as', 'Save As…', 'image.exportFormat', 'Ctrl+Shift+S'),
      item('file.save-copy', 'Save a Copy…', 'image.exportFormat'),
      item('file.revert', 'Revert', 'image.restoreSnapshot'),
      item('file.invite', 'Invite to Edit…', 'image.inviteToEdit'),
      item('file.share-review', 'Share for Review…', 'image.createShareLink'),
      item('file.export-quick', 'Quick Export', 'image.exportAs', 'Ctrl+Alt+Shift+W'),
      item('file.export-as', 'Export As…', 'image.exportAs'),
      item('file.export-prefs', 'Export Preferences…', 'image.preferences'),
      item('file.export-artboards', 'Artboards to Files…', 'image.batchProcess'),
      item('file.export-comps', 'Layer Comps to Files…', 'image.batchProcess'),
      item('file.export-layers', 'Layers to Files…', 'image.batchProcess'),
      item('file.export-lut', 'Colour Lookup Tables…', 'image.exportCubeLut'),
      item('file.export-paths', 'Paths to Illustrator…', 'image.exportFormat (svg paths)'),
      item('file.export-video', 'Render Video…', 'image.exportVideo'),
      item('file.export-datasets', 'Data Sets as Files…', 'image.exportDataSets'),
      item('file.generate-assets', 'Generate Image Assets', 'image.batchProcess'),
      item('file.share', 'Share…', 'image.createShareLink'),
      item('file.stock', 'Search Stock…', 'image.searchStock'),
      item('file.place-embedded', 'Place Embedded…', 'image.placeStock'),
      item('file.place-linked', 'Place Linked…', 'image.convertSmartObject'),
      item('file.package', 'Package…', 'image.exportFormat (psd + fonts report)'),
      item('file.automate-batch', 'Automate: Batch…', 'image.batchProcess'),
      item('file.automate-pdf', 'Automate: PDF Presentation…', 'image.pdfPresentation'),
      item('file.automate-droplet', 'Automate: Create Droplet…', 'image.runDroplet'),
      item(
        'file.automate-crop-straighten',
        'Automate: Crop and Straighten Photos',
        'image.autoCrop',
      ),
      item('file.automate-contact', 'Automate: Contact Sheet II…', 'image.contactSheet'),
      item('file.automate-mode', 'Automate: Conditional Mode Change…', 'image.convertMode'),
      item('file.automate-fit', 'Automate: Fit Image…', 'image.resizeImage'),
      item('file.automate-lens', 'Automate: Lens Correction…', 'image.applyFilter'),
      item('file.automate-hdr', 'Automate: Merge to HDR Pro…', 'image.mergeHdr'),
      item('file.automate-photomerge', 'Automate: Photomerge…', 'image.photomerge'),
      item('file.automate-picture-package', 'Automate: Picture Package…', 'image.picturePackage'),
      item('file.scripts', 'Scripts', 'image.runScript'),
      item('file.import-datasets', 'Import: Variable Data Sets…', 'image.importDataSets'),
      item('file.import-annotations', 'Import: Annotations…', 'image.addComment'),
      item('file.import-video-frames', 'Import: Video Frames to Layers…', 'image.importVideo'),
      item(
        'file.import-wia',
        'Import: WIA Support',
        undefined,
        undefined,
        'Scanner import status: use OS scan to file, then Open',
      ),
      item('file.info', 'File Info…', 'image.describeDocument'),
      item('file.print', 'Print…', 'image.exportPdf', 'Ctrl+P'),
      item('file.print-one', 'Print One Copy', 'image.exportPdf', 'Ctrl+Alt+Shift+P'),
      item('file.exit', 'Exit', undefined, undefined, 'Shell close equivalent'),
    ],
  },
  {
    menu: 'Edit',
    items: [
      item('edit.undo', 'Undo', 'image.undo', 'Ctrl+Z'),
      item('edit.redo', 'Redo', 'image.redo', 'Ctrl+Shift+Z'),
      item('edit.step-back', 'Step Backward', 'image.historyJump', 'Ctrl+Alt+Z'),
      item('edit.step-forward', 'Step Forward', 'image.historyJump', 'Ctrl+Shift+Alt+Z'),
      item('edit.fade', 'Fade…', 'image.historyBrush', 'Ctrl+Shift+F'),
      item('edit.cut', 'Cut', 'image.clipboardPlan', 'Ctrl+X'),
      item('edit.copy', 'Copy', 'image.clipboardPlan', 'Ctrl+C'),
      item('edit.copy-merged', 'Copy Merged', 'image.clipboardPlan', 'Ctrl+Shift+C'),
      item('edit.paste', 'Paste', 'image.clipboardPlan', 'Ctrl+V'),
      item('edit.paste-in-place', 'Paste Special: In Place', 'image.clipboardPlan', 'Ctrl+Shift+V'),
      item('edit.paste-into', 'Paste Special: Into', 'image.clipboardPlan', 'Ctrl+Alt+Shift+V'),
      item('edit.paste-outside', 'Paste Special: Outside', 'image.clipboardPlan'),
      item('edit.clear', 'Clear', 'image.clearSelection', 'Delete'),
      item('edit.search', 'Search…', 'image.searchStock'),
      item('edit.spelling', 'Check Spelling…', 'image.describeDocument'),
      item('edit.find-replace-text', 'Find and Replace Text…', 'image.updateText'),
      item('edit.fill', 'Fill…', 'image.fill', 'Shift+F5'),
      item('edit.stroke', 'Stroke…', 'image.strokePath'),
      item('edit.content-aware-fill', 'Content-Aware Fill…', 'image.contentAwareFill'),
      item('edit.content-aware-scale', 'Content-Aware Scale', 'image.transformLayer'),
      item('edit.puppet-warp', 'Puppet Warp', 'image.liquify'),
      item('edit.perspective-warp', 'Perspective Warp', 'image.transformLayer'),
      item('edit.free-transform', 'Free Transform', 'image.transformLayer', 'Ctrl+T'),
      item('edit.transform-again', 'Transform Again', 'image.transformLayer', 'Ctrl+Shift+T'),
      item('edit.auto-align', 'Auto-Align Layers', 'image.photomerge'),
      item('edit.auto-blend', 'Auto-Blend Layers', 'image.focusStack'),
      item('edit.define-brush', 'Define Brush Preset…', 'image.saveAutomation'),
      item('edit.define-pattern', 'Define Pattern…', 'image.saveAutomation'),
      item('edit.define-shape', 'Define Custom Shape…', 'image.addShapeLayer'),
      item('edit.purge', 'Purge', 'image.purgeHistory'),
      item('edit.pdf-presets', 'Adobe PDF Presets', 'image.exportPdf'),
      item('edit.preset-manager', 'Presets: Preset Manager…', 'image.workspaceState'),
      item('edit.preset-migrate', 'Presets: Migrate Presets…', 'image.importShortcutSet'),
      item(
        'edit.preset-export-import',
        'Presets: Export/Import Presets…',
        'image.exportShortcutSet',
      ),
      item('edit.remote-connections', 'Remote Connections…', 'image.webCompanionStatus'),
      item('edit.colour-settings', 'Colour Settings…', 'image.convertProfile', 'Ctrl+Shift+K'),
      item('edit.assign-profile', 'Assign Profile…', 'image.assignProfile'),
      item('edit.convert-profile', 'Convert to Profile…', 'image.convertProfile'),
      item(
        'edit.keyboard-shortcuts',
        'Keyboard Shortcuts…',
        'image.shortcutCatalogue',
        'Ctrl+Alt+Shift+K',
      ),
      item('edit.menus', 'Menus…', 'image.menuCatalogue'),
      item('edit.toolbar', 'Toolbar…', 'image.workspaceState'),
      item('edit.preferences', 'Preferences', 'image.preferences', 'Ctrl+K'),
    ],
  },
  {
    menu: 'Image',
    items: [
      item('image.mode', 'Mode', 'image.convertMode'),
      item('image.adjustments', 'Adjustments', 'image.addAdjustmentLayer'),
      item('image.auto-tone', 'Auto Tone', 'image.adjust', 'Ctrl+Shift+L'),
      item('image.auto-contrast', 'Auto Contrast', 'image.adjust', 'Ctrl+Alt+Shift+L'),
      item('image.auto-colour', 'Auto Colour', 'image.adjust', 'Ctrl+Shift+B'),
      item('image.size', 'Image Size…', 'image.resizeImage', 'Ctrl+Alt+I'),
      item('image.canvas-size', 'Canvas Size…', 'image.resizeCanvas', 'Ctrl+Alt+C'),
      item('image.rotation', 'Image Rotation', 'image.rotateFlip'),
      item('image.crop', 'Crop', 'image.cropToSelection'),
      item('image.trim', 'Trim…', 'image.trim'),
      item('image.reveal-all', 'Reveal All', 'image.resizeCanvas'),
      item('image.duplicate', 'Duplicate…', 'image.duplicateDocument'),
      item('image.apply-image', 'Apply Image…', 'image.applyCubeLut'),
      item('image.calculations', 'Calculations…', 'image.stackStatistics'),
      item('image.variables', 'Variables', 'image.defineVariable'),
      item('image.apply-dataset', 'Apply Data Set…', 'image.applyDataSet'),
      item('image.trap', 'Trap… (CMYK)', 'image.separations'),
      item('image.analysis-scale', 'Analysis: Set Measurement Scale…', 'image.setMeasurementScale'),
      item('image.analysis-points', 'Analysis: Select Data Points…', 'image.addColorSampler'),
      item('image.analysis-record', 'Analysis: Record Measurements', 'image.measureDistance'),
      item('image.analysis-tools', 'Analysis: Ruler/Count/Note Tools', 'image.createCountGroup'),
      item('image.analysis-markers', 'Analysis: Measurement Scale Markers', 'image.measurementLog'),
    ],
  },
  {
    menu: 'Layer',
    items: [
      item('layer.new', 'New Layer…', 'image.addLayer', 'Ctrl+Shift+N'),
      item('layer.from-background', 'New Layer from Background', 'image.addLayer'),
      item('layer.group', 'New Group…', 'image.groupLayers'),
      item('layer.group-from-layers', 'Group from Layers…', 'image.groupLayers'),
      item('layer.via-copy', 'Layer via Copy', 'image.duplicateLayer', 'Ctrl+J'),
      item('layer.via-cut', 'Layer via Cut', 'image.duplicateLayer', 'Ctrl+Shift+J'),
      item(
        'layer.artboard',
        'New Artboard…',
        undefined,
        undefined,
        'Artboards live in the Vector panel',
      ),
      item('layer.frame-from-layer', 'Frame from Layer', 'image.addFrameLayer'),
      item('layer.convert-frame', 'Convert to Frame', 'image.addFrameLayer'),
      item('layer.duplicate', 'Duplicate Layer…', 'image.duplicateLayer'),
      item('layer.delete', 'Delete Layer', 'image.deleteLayer'),
      item('layer.delete-hidden', 'Delete Hidden Layers', 'image.deleteLayer'),
      item('layer.quick-export', 'Quick Export', 'image.exportAs'),
      item('layer.export-as', 'Export As…', 'image.exportAs'),
      item('layer.rename', 'Rename Layer…', 'image.renameLayer'),
      item('layer.style', 'Layer Style', 'image.setLayerStyle'),
      item('layer.smart-filters', 'Smart Filters', 'image.addSmartFilter'),
      item('layer.fill-layer', 'New Fill Layer', 'image.addFillLayer'),
      item('layer.adjustment-layer', 'New Adjustment Layer', 'image.addAdjustmentLayer'),
      item('layer.mask', 'Layer Mask', 'image.addMask'),
      item('layer.vector-mask', 'Vector Mask', 'image.addMask'),
      item('layer.clipping', 'Create/Release Clipping Mask', 'image.setClipped', 'Ctrl+Alt+G'),
      item('layer.smart-objects', 'Smart Objects', 'image.convertSmartObject'),
      item('layer.video', 'Video Layers', 'image.addVideoClip'),
      item('layer.rasterize', 'Rasterize', 'image.rasterizeLayer'),
      item('layer.slice', 'New Layer Based Slice', 'image.exportAs'),
      item('layer.group-ungroup', 'Group / Ungroup Layers', 'image.groupLayers', 'Ctrl+G'),
      item('layer.hide-show', 'Hide / Show Layers', 'image.setLayerVisibility'),
      item('layer.arrange', 'Arrange', 'image.moveLayer'),
      item('layer.combine-shapes', 'Combine Shapes', 'image.addShapeLayer'),
      item('layer.align', 'Align', 'image.alignLayers'),
      item('layer.distribute', 'Distribute', 'image.alignLayers'),
      item('layer.lock', 'Lock Layers…', 'image.setLayerLocked'),
      item('layer.link', 'Link / Unlink Layers', 'image.groupLayers'),
      item('layer.select', 'Select Layers', 'image.selectLayers'),
      item('layer.find', 'Find Layers…', 'image.describeDocument'),
      item('layer.merge-down', 'Merge Down', 'image.mergeDown', 'Ctrl+E'),
      item('layer.merge-visible', 'Merge Visible', 'image.mergeVisible', 'Ctrl+Shift+E'),
      item('layer.flatten', 'Flatten Image', 'image.flatten'),
      item('layer.matting', 'Matting (Defringe / Remove Matte)', 'image.aiRemoveBackground'),
    ],
  },
  {
    menu: 'Type',
    items: [
      item('type.panels', 'Character / Paragraph / Styles / Glyphs Panels', 'image.glyphs'),
      item('type.anti-alias', 'Anti-Alias', 'image.updateText'),
      item('type.orientation', 'Orientation', 'image.updateText'),
      item('type.opentype', 'OpenType', 'image.updateText'),
      item('type.extras', 'Extras (Strikethrough/Underline/Caps/Super/Sub)', 'image.updateText'),
      item('type.warp', 'Warp Text…', 'image.updateText'),
      item('type.work-path', 'Create Work Path', 'image.selectionToPath'),
      item('type.convert-shape', 'Convert to Shape', 'image.addShapeLayer'),
      item('type.rasterize', 'Rasterize Type Layer', 'image.rasterizeLayer'),
      item('type.match-font', 'Match Font…', 'image.fonts'),
      item('type.font-preview', 'Font Preview Size', 'image.fonts'),
      item('type.language', 'Language Options', 'image.accessibilityPrefs'),
      item('type.update-all', 'Update All Text Layers', 'image.updateText'),
      item('type.replace-missing', 'Replace All Missing Fonts…', 'image.documentFonts'),
      item('type.lorem', 'Paste Lorem Ipsum', 'image.addTextLayer'),
      item('type.load-styles', 'Load Default Type Styles', 'image.workspaceState'),
      item('type.save-styles', 'Save Default Type Styles', 'image.workspaceState'),
    ],
  },
  {
    menu: 'Select',
    items: [
      item('select.all', 'All', 'image.setSelection', 'Ctrl+A'),
      item('select.deselect', 'Deselect', 'image.setSelection', 'Ctrl+D'),
      item('select.reselect', 'Reselect', 'image.setSelection', 'Ctrl+Shift+D'),
      item('select.inverse', 'Inverse', 'image.invertSelection', 'Ctrl+Shift+I'),
      item('select.all-layers', 'All Layers', 'image.selectLayers', 'Ctrl+Alt+A'),
      item('select.deselect-layers', 'Deselect Layers', 'image.selectLayers'),
      item('select.find-layers', 'Find Layers', 'image.describeDocument'),
      item('select.isolate', 'Isolate Layers', 'image.setLayerVisibility'),
      item('select.colour-range', 'Colour Range…', 'image.aiSegment'),
      item('select.focus-area', 'Focus Area…', 'image.aiSegment'),
      item('select.subject', 'Subject', 'image.aiSegment'),
      item('select.sky', 'Sky', 'image.aiSegment'),
      item('select.background', 'Background', 'image.aiRemoveBackground'),
      item('select.people', 'People', 'image.aiSegment'),
      item('select.landscape', 'Landscape', 'image.aiSegment'),
      item('select.and-mask', 'Select and Mask…', 'image.addMask'),
      item(
        'select.modify',
        'Modify (Border/Smooth/Expand/Contract/Feather)',
        'image.modifySelection',
      ),
      item('select.grow', 'Grow', 'image.modifySelection'),
      item('select.similar', 'Similar', 'image.aiSegment'),
      item('select.transform', 'Transform Selection', 'image.transformLayer'),
      item('select.quick-mask', 'Edit in Quick Mask Mode', 'image.addMask', 'Q'),
      item('select.load', 'Load Selection…', 'image.setSelection'),
      item('select.save', 'Save Selection…', 'image.setSelection'),
      item(
        'select.3d-extrusion',
        'New 3D Extrusion',
        undefined,
        undefined,
        '3D workspace lives in the 3D Model panel',
      ),
    ],
  },
  {
    menu: 'Filter',
    items: [
      item('filter.last', 'Last Filter', 'image.applyFilter', 'Ctrl+F'),
      item('filter.smart', 'Convert for Smart Filters', 'image.addSmartFilter'),
      item('filter.gallery', 'Filter Gallery…', 'image.applyFilter'),
      item('filter.adaptive-wide', 'Adaptive Wide Angle…', 'image.applyFilter'),
      item('filter.camera-raw', 'Camera Raw Filter…', 'image.rawDevelop', 'Ctrl+Shift+A'),
      item('filter.lens-correction', 'Lens Correction…', 'image.applyFilter', 'Ctrl+Shift+R'),
      item('filter.liquify', 'Liquify…', 'image.liquify', 'Ctrl+Shift+X'),
      item('filter.vanishing-point', 'Vanishing Point…', 'image.applyFilter', 'Ctrl+Alt+V'),
      item('filter.neural', 'Neural Filters…', 'image.aiNeuralFilter'),
      item('filter.blur', 'Blur', 'image.applyFilter'),
      item('filter.blur-gallery', 'Blur Gallery', 'image.applyFilter'),
      item('filter.distort', 'Distort', 'image.applyFilter'),
      item('filter.noise', 'Noise', 'image.applyFilter'),
      item('filter.pixelate', 'Pixelate', 'image.applyFilter'),
      item('filter.render', 'Render', 'image.applyFilter'),
      item('filter.sharpen', 'Sharpen', 'image.applyFilter'),
      item('filter.stylize', 'Stylize', 'image.applyFilter'),
      item('filter.other', 'Other', 'image.applyFilter'),
      item(
        'filter.digimarc',
        'Digimarc',
        undefined,
        undefined,
        'Watermark status: provenance/content credentials instead',
      ),
    ],
  },
  {
    menu: '3D',
    items: [
      item('3d.new-file', 'New 3D Layer from File…', undefined, undefined, '3D Model panel'),
      item('3d.postcard', 'New 3D Postcard', undefined, undefined, '3D Model panel'),
      item('3d.plane', 'New Mesh from Plane', undefined, undefined, '3D Model panel'),
      item('3d.volume', 'New Mesh from Volume', undefined, undefined, '3D Model panel'),
      item('3d.merge', 'Merge 3D Layers', undefined, undefined, '3D Model panel'),
      item('3d.export', 'Export 3D Layer…', undefined, undefined, '3D Model panel glTF export'),
      item('3d.render', 'Render', undefined, undefined, '3D Model panel'),
      item('3d.print', '3D Print Settings…', undefined, undefined, 'CAD panel manufacturing'),
      item('3d.ground-plane', 'Ground Plane', undefined, undefined, '3D Model panel'),
      item('3d.paint-system', 'Paint System', undefined, undefined, '3D Model panel sculpt paint'),
      item('3d.uv', 'UV Overlays', undefined, undefined, '3D Model panel'),
      item('3d.cross-section', 'Cross Section', undefined, undefined, '3D Model panel'),
      item('3d.camera', 'Camera Views', undefined, undefined, '3D Model panel'),
      item('3d.lights', 'Light Presets', undefined, undefined, '3D Model panel'),
      item('3d.materials', 'Materials', undefined, undefined, '3D Model panel'),
      item('3d.split-extrusion', 'Split Extrusion', undefined, undefined, '3D Model panel'),
    ],
  },
  {
    menu: 'View',
    items: [
      item('view.proof-setup', 'Proof Setup', 'image.proofPreview'),
      item('view.proof-colours', 'Proof Colours', 'image.proofPreview', 'Ctrl+Y'),
      item('view.gamut', 'Gamut Warning', 'image.proofPreview', 'Ctrl+Shift+Y'),
      item('view.pixel-aspect', 'Pixel Aspect Ratio', 'image.resizeImage'),
      item('view.32bit-preview', '32-Bit Preview Options…', 'image.convertMode'),
      item('view.zoom-in', 'Zoom In', 'panel zoom', 'Ctrl++'),
      item('view.zoom-out', 'Zoom Out', 'panel zoom', 'Ctrl+-'),
      item('view.fit', 'Fit on Screen', 'panel zoom', 'Ctrl+0'),
      item('view.100', '100%', 'panel zoom', 'Ctrl+1'),
      item('view.200', '200%', 'panel zoom', 'Ctrl+2'),
      item('view.print-size', 'Print Size', 'panel zoom'),
      item('view.flip', 'Flip Horizontal', 'panel canvas flip'),
      item('view.screen-mode', 'Screen Mode', 'shell zen mode', 'F'),
      item('view.extras', 'Extras', 'panel overlays', 'Ctrl+H'),
      item('view.show', 'Show', 'panel overlays'),
      item('view.rulers', 'Rulers', 'image.rulerTicks', 'Ctrl+R'),
      item('view.snap', 'Snap', 'image.preferences', 'Ctrl+Shift+;'),
      item('view.snap-to', 'Snap To', 'image.preferences'),
      item('view.lock-guides', 'Lock Guides', 'image.preferences', 'Ctrl+Alt+;'),
      item('view.clear-guides', 'Clear Guides', 'image.preferences'),
      item('view.clear-artboard-guides', 'Clear Selected Artboard Guides', 'image.preferences'),
      item('view.new-guide', 'New Guide…', 'image.preferences'),
      item('view.guide-layout', 'New Guide Layout…', 'image.preferences'),
      item('view.guides-shape', 'Guides from Shape', 'image.preferences'),
      item('view.lock-slices', 'Lock Slices', 'image.preferences'),
      item('view.clear-slices', 'Clear Slices', 'image.preferences'),
    ],
  },
  {
    menu: 'Window',
    items: [
      item('window.arrange', 'Arrange', 'shell layout'),
      item('window.workspace', 'Workspace', 'image.setActiveWorkspace'),
      item('window.extensions', 'Extensions', 'image.registerPlugin'),
      item('window.panels', 'Panels (Actions…Timeline)', 'image.workspaceState'),
      item('window.options', 'Options', 'image.workspaceState'),
      item('window.tools', 'Tools', 'image.workspaceState'),
      item('window.documents', 'Open Documents', 'image.list'),
    ],
  },
  {
    menu: 'Help',
    items: [
      item('help.home', 'Help Home', 'shell help centre'),
      item('help.tutorials', 'Tutorials', 'image.homeScreen'),
      item('help.system-info', 'System Info…', 'image.engineReport'),
      item('help.about', 'About…', 'image.engineReport'),
      item('help.feedback', 'Feedback', 'shell help centre'),
      item(
        'help.updates',
        'Updates',
        undefined,
        undefined,
        'Update status: Dockflow ships continuously on the VM',
      ),
    ],
  },
];

export function flattenMenus(catalogue: MenuGroup[] = MENU_CATALOGUE) {
  return catalogue.flatMap((group) =>
    group.items.map((menuItem) => ({ menu: group.menu, ...menuItem })),
  );
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchMenus(query: string, catalogue: MenuGroup[] = MENU_CATALOGUE) {
  const q = fold(query.trim());
  const all = flattenMenus(catalogue);
  if (!q) return all;
  return all.filter(
    (m) => fold(m.label).includes(q) || fold(m.menu).includes(q) || m.id.includes(q),
  );
}

export interface MenuCustomisationEntry {
  id: string;
  hidden?: boolean | undefined;
  color?: string | null | undefined;
}

/** Apply §22 menu customisation (hide + colour) over the catalogue. */
export function applyMenuCustomisation(
  customisation: MenuCustomisationEntry[],
  catalogue: MenuGroup[] = MENU_CATALOGUE,
) {
  const byId = new Map(customisation.map((c) => [c.id, c]));
  return catalogue.map((group) => ({
    menu: group.menu,
    items: group.items
      .filter((menuItem) => !byId.get(menuItem.id)?.hidden)
      .map((menuItem) => ({ ...menuItem, color: byId.get(menuItem.id)?.color ?? null })),
  }));
}

export function menuSummary(catalogue: MenuGroup[] = MENU_CATALOGUE) {
  const all = flattenMenus(catalogue);
  return {
    menus: catalogue.map((g) => g.menu),
    total: all.length,
    available: all.filter((m) => m.status === 'available').length,
    statusOnly: all.filter((m) => m.status === 'status').length,
    withShortcut: all.filter((m) => m.shortcut).length,
  };
}

// ------------------------------------------------------------ §29 shortcuts

export interface ShortcutBinding {
  command: string;
  label: string;
  group: string;
  /** Photoshop default, Ctrl-based; Cmd on macOS. */
  keys: string;
  rebindable: true;
}

const sc = (command: string, label: string, group: string, keys: string): ShortcutBinding => ({
  command,
  label,
  group,
  keys,
  rebindable: true,
});

export const TOOL_GROUPS: { key: string; tools: string[] }[] = [
  { key: 'V', tools: ['Move', 'Artboard'] },
  { key: 'M', tools: ['Rectangle Marquee', 'Elliptical Marquee', 'Single Row', 'Single Column'] },
  { key: 'L', tools: ['Lasso', 'Polygonal Lasso', 'Magnetic Lasso'] },
  { key: 'W', tools: ['Object Selection', 'Quick Selection', 'Magic Wand'] },
  { key: 'C', tools: ['Crop', 'Perspective Crop', 'Slice', 'Slice Select'] },
  { key: 'I', tools: ['Eyedropper', 'Colour Sampler', 'Ruler', 'Note', 'Count'] },
  {
    key: 'J',
    tools: ['Spot Healing', 'Healing Brush', 'Patch', 'Content-Aware Move', 'Red Eye', 'Remove'],
  },
  { key: 'B', tools: ['Brush', 'Pencil', 'Colour Replacement', 'Mixer Brush'] },
  { key: 'S', tools: ['Clone Stamp', 'Pattern Stamp'] },
  { key: 'Y', tools: ['History Brush', 'Art History Brush'] },
  { key: 'E', tools: ['Eraser', 'Background Eraser', 'Magic Eraser'] },
  { key: 'G', tools: ['Gradient', 'Paint Bucket'] },
  { key: 'O', tools: ['Dodge', 'Burn', 'Sponge'] },
  { key: 'P', tools: ['Pen', 'Freeform Pen', 'Curvature Pen', 'Add/Delete/Convert Point'] },
  { key: 'T', tools: ['Horizontal Type', 'Vertical Type', 'Type Masks'] },
  { key: 'A', tools: ['Path Selection', 'Direct Selection'] },
  {
    key: 'U',
    tools: [
      'Rectangle',
      'Rounded Rectangle',
      'Ellipse',
      'Polygon',
      'Line',
      'Custom Shape',
      'Frame',
    ],
  },
  { key: 'H', tools: ['Hand', 'Rotate View'] },
  { key: 'R', tools: ['Rotate View'] },
  { key: 'Z', tools: ['Zoom'] },
];

/** Shift+letter cycles within the tool group. */
export function cycleTool(key: string, currentTool: string, backwards = false): string | null {
  const group = TOOL_GROUPS.find((g) => g.key === key.toUpperCase());
  if (!group) return null;
  const index = group.tools.indexOf(currentTool);
  if (index === -1) return group.tools[0];
  const next = (index + (backwards ? -1 : 1) + group.tools.length) % group.tools.length;
  return group.tools[next];
}

export const SHORTCUT_CATALOGUE: ShortcutBinding[] = [
  ...TOOL_GROUPS.map((g) =>
    sc(`tool.${g.key.toLowerCase()}`, `${g.tools[0]} tool`, 'Tools', g.key),
  ),
  sc('colour.default', 'Default foreground/background colours', 'Tools', 'D'),
  sc('colour.swap', 'Swap foreground/background colours', 'Tools', 'X'),
  sc('select.quick-mask', 'Quick Mask mode', 'Tools', 'Q'),
  sc('view.screen-mode', 'Screen mode cycle', 'Tools', 'F'),
  sc('tool.cycle', 'Cycle tool group', 'Tools', 'Shift+letter'),
  sc('file.new', 'New document', 'File/Edit', 'Ctrl+N'),
  sc('file.open', 'Open', 'File/Edit', 'Ctrl+O'),
  sc('file.save', 'Save', 'File/Edit', 'Ctrl+S'),
  sc('file.close', 'Close', 'File/Edit', 'Ctrl+W'),
  sc('file.print', 'Print', 'File/Edit', 'Ctrl+P'),
  sc('file.save-as', 'Save As', 'File/Edit', 'Ctrl+Shift+S'),
  sc('file.save-web', 'Save for Web', 'File/Edit', 'Ctrl+Shift+Alt+S'),
  sc('file.quick-export', 'Quick Export', 'File/Edit', 'Ctrl+Alt+Shift+W'),
  sc('edit.undo', 'Undo', 'File/Edit', 'Ctrl+Z'),
  sc('edit.redo', 'Redo', 'File/Edit', 'Ctrl+Shift+Z'),
  sc('edit.step-back', 'Step backward', 'File/Edit', 'Ctrl+Alt+Z'),
  sc('edit.step-forward', 'Step forward', 'File/Edit', 'Ctrl+Shift+Alt+Z'),
  sc('edit.cut', 'Cut', 'File/Edit', 'Ctrl+X'),
  sc('edit.copy', 'Copy', 'File/Edit', 'Ctrl+C'),
  sc('edit.paste', 'Paste', 'File/Edit', 'Ctrl+V'),
  sc('edit.copy-merged', 'Copy merged', 'File/Edit', 'Ctrl+Shift+C'),
  sc('edit.paste-in-place', 'Paste in place', 'File/Edit', 'Ctrl+Shift+V'),
  sc('edit.paste-into', 'Paste into', 'File/Edit', 'Ctrl+Alt+Shift+V'),
  sc('edit.clear', 'Clear', 'File/Edit', 'Delete'),
  sc('edit.fill', 'Fill dialog', 'File/Edit', 'Shift+F5'),
  sc('edit.free-transform', 'Free Transform', 'File/Edit', 'Ctrl+T'),
  sc('edit.transform-again', 'Transform again', 'File/Edit', 'Ctrl+Shift+T'),
  sc('edit.transform-again-copy', 'Transform again with copy', 'File/Edit', 'Ctrl+Shift+Alt+T'),
  sc('view.fit-variant', 'Fit on screen variant', 'File/Edit', 'Ctrl+Alt+0'),
  sc('layer.via-copy', 'Layer via copy', 'Layers', 'Ctrl+J'),
  sc('layer.via-cut', 'Layer via cut', 'Layers', 'Ctrl+Shift+J'),
  sc('layer.new-dialog', 'New layer dialog', 'Layers', 'Ctrl+Shift+N'),
  sc('layer.new', 'New layer (no dialog)', 'Layers', 'Ctrl+Alt+Shift+N'),
  sc('layer.group', 'Group layers', 'Layers', 'Ctrl+G'),
  sc('layer.ungroup', 'Ungroup layers', 'Layers', 'Ctrl+Shift+G'),
  sc('layer.merge-down', 'Merge down', 'Layers', 'Ctrl+E'),
  sc('layer.merge-visible', 'Merge visible', 'Layers', 'Ctrl+Shift+E'),
  sc('layer.stamp-visible', 'Stamp visible', 'Layers', 'Ctrl+Shift+Alt+E'),
  sc('layer.clipping', 'Clipping mask', 'Layers', 'Ctrl+Alt+G'),
  sc('layer.send-backward', 'Send backward', 'Layers', 'Ctrl+['),
  sc('layer.bring-forward', 'Bring forward', 'Layers', 'Ctrl+]'),
  sc('layer.to-back', 'Send to back', 'Layers', 'Ctrl+Shift+['),
  sc('layer.to-front', 'Bring to front', 'Layers', 'Ctrl+Shift+]'),
  sc('layer.select-below', 'Select layer below', 'Layers', 'Alt+['),
  sc('layer.select-above', 'Select layer above', 'Layers', 'Alt+]'),
  sc('layer.add-below', 'Add layer below to selection', 'Layers', 'Shift+Alt+['),
  sc('layer.add-above', 'Add layer above to selection', 'Layers', 'Shift+Alt+]'),
  sc('layer.select-bottom', 'Select bottom layer', 'Layers', 'Alt+,'),
  sc('layer.select-top', 'Select top layer', 'Layers', 'Alt+.'),
  sc('layer.opacity-number', 'Layer opacity (number keys)', 'Layers', '0-9'),
  sc('layer.fill-number', 'Layer fill (Shift+number)', 'Layers', 'Shift+0-9'),
  sc('layer.lock-transparent', 'Lock transparent pixels', 'Layers', '/'),
  sc('layer.blend-cycle', 'Cycle blend mode', 'Layers', 'Shift+-/+'),
  sc('layer.blend-direct', 'Blend mode direct (Alt+Shift+letter)', 'Layers', 'Alt+Shift+letter'),
  sc('select.all', 'Select all', 'Selections/Paths', 'Ctrl+A'),
  sc('select.deselect', 'Deselect', 'Selections/Paths', 'Ctrl+D'),
  sc('select.reselect', 'Reselect', 'Selections/Paths', 'Ctrl+Shift+D'),
  sc('select.inverse', 'Inverse selection', 'Selections/Paths', 'Ctrl+Shift+I'),
  sc('select.feather', 'Feather selection', 'Selections/Paths', 'Ctrl+Alt+D'),
  sc('select.feather-dialog', 'Feather dialog', 'Selections/Paths', 'Shift+F6'),
  sc('path.to-selection', 'Path to selection', 'Selections/Paths', 'Ctrl+Enter'),
  sc('edit.commit', 'Commit path/type/transform', 'Selections/Paths', 'Enter'),
  sc('edit.cancel', 'Cancel', 'Selections/Paths', 'Esc'),
  sc('view.fit', 'Fit on screen', 'View', 'Ctrl+0'),
  sc('view.100', '100% zoom', 'View', 'Ctrl+1'),
  sc('view.200', '200% zoom', 'View', 'Ctrl+2'),
  sc('view.zoom-in', 'Zoom in', 'View', 'Ctrl++'),
  sc('view.zoom-out', 'Zoom out', 'View', 'Ctrl+-'),
  sc('view.rulers', 'Rulers', 'View', 'Ctrl+R'),
  sc('view.guides', 'Guides', 'View', 'Ctrl+;'),
  sc('view.grid', 'Grid', 'View', "Ctrl+'"),
  sc('view.extras', 'Extras', 'View', 'Ctrl+H'),
  sc('view.target-path', 'Target path', 'View', 'Ctrl+Shift+H'),
  sc('view.proof', 'Proof colours', 'View', 'Ctrl+Y'),
  sc('view.gamut', 'Gamut warning', 'View', 'Ctrl+Shift+Y'),
  sc('view.panels', 'Show/hide panels', 'View', 'Tab'),
  sc('view.side-panels', 'Show/hide side panels', 'View', 'Shift+Tab'),
  sc('view.fullscreen', 'Full screen cycle', 'View', 'F'),
  sc('paint.brush-size', 'Brush size', 'Painting', '[ ]'),
  sc('paint.brush-hardness', 'Brush hardness', 'Painting', 'Shift+[ ]'),
  sc('paint.opacity-number', 'Brush opacity (number keys)', 'Painting', '0-9'),
  sc('paint.flow-number', 'Brush flow (Shift+number)', 'Painting', 'Shift+0-9'),
  sc('paint.brush-hud', 'Brush size/hardness HUD', 'Painting', 'Alt+right-drag'),
  sc('paint.eyedropper', 'Eyedropper from painting tools', 'Painting', 'Alt+click'),
  sc('paint.precise-cursor', 'Precise cursor', 'Painting', 'Caps Lock'),
  sc('type.align-left', 'Align left', 'Type', 'Ctrl+Shift+L'),
  sc('type.align-centre', 'Align centre', 'Type', 'Ctrl+Shift+C'),
  sc('type.align-right', 'Align right', 'Type', 'Ctrl+Shift+R'),
  sc('type.justify', 'Justify', 'Type', 'Ctrl+Shift+J'),
  sc('type.size-up', 'Increase type size', 'Type', 'Ctrl+Shift+>'),
  sc('type.size-down', 'Decrease type size', 'Type', 'Ctrl+Shift+<'),
  sc('type.kerning', 'Kerning / leading', 'Type', 'Alt+arrows'),
  sc('type.all-caps', 'All caps', 'Type', 'Ctrl+Shift+X'),
  sc('type.small-caps', 'Small caps', 'Type', 'Ctrl+Shift+K'),
  sc('type.underline', 'Underline', 'Type', 'Ctrl+Shift+U'),
  sc('type.strikethrough', 'Strikethrough', 'Type', 'Ctrl+Shift+/'),
  sc('type.character-panel', 'Character panel', 'Type', 'Ctrl+Alt+T'),
  sc('type.paragraph-panel', 'Paragraph panel', 'Type', 'Ctrl+Alt+Shift+T'),
  sc('dialog.reset', 'Reset adjustment dialog', 'Dialogs', 'Alt+Reset'),
  sc('dialog.curve-point', 'Add channel curve point', 'Dialogs', 'Ctrl+click'),
  sc('dialog.nudge-slider', 'Nudge slider', 'Dialogs', 'Arrow keys'),
  sc('dialog.nudge-slider-10', 'Nudge slider ×10', 'Dialogs', 'Shift+arrow'),
  sc('nudge.1', 'Nudge layer/selection 1 px', 'Nudge', 'Arrows'),
  sc('nudge.10', 'Nudge layer/selection 10 px', 'Nudge', 'Shift+arrows'),
  sc('action.function-keys', 'Function keys / custom action keys', 'Actions', 'F1-F12'),
];

/** macOS mapping: Ctrl becomes Cmd through the Dockflow registry. */
export function macKeys(keys: string): string {
  return keys.replaceAll('Ctrl+', 'Cmd+').replaceAll('Alt+', 'Option+');
}

export function shortcutForPlatform(
  binding: ShortcutBinding,
  platform: 'mac' | 'windows' | 'linux',
) {
  return platform === 'mac' ? macKeys(binding.keys) : binding.keys;
}

/** Number-key opacity/flow: 1–9 = 10–90%, 0 = 100%; two quick digits
 * give an exact percent (Photoshop behaviour). */
export function numberKeyPercent(digits: string): number | null {
  if (!/^\d{1,2}$/.test(digits)) return null;
  if (digits.length === 1) return digits === '0' ? 100 : Number(digits) * 10;
  return clamp(Number(digits), 0, 100);
}

export const BLEND_MODE_ORDER = [
  'normal',
  'dissolve',
  'darken',
  'multiply',
  'color-burn',
  'linear-burn',
  'darker-color',
  'lighten',
  'screen',
  'color-dodge',
  'linear-dodge',
  'lighter-color',
  'overlay',
  'soft-light',
  'hard-light',
  'vivid-light',
  'linear-light',
  'pin-light',
  'hard-mix',
  'difference',
  'exclusion',
  'subtract',
  'divide',
  'hue',
  'saturation',
  'color',
  'luminosity',
] as const;

export function cycleBlendMode(current: string, direction: 1 | -1): string {
  const index = BLEND_MODE_ORDER.indexOf(current as (typeof BLEND_MODE_ORDER)[number]);
  const from = index === -1 ? 0 : index;
  return BLEND_MODE_ORDER[(from + direction + BLEND_MODE_ORDER.length) % BLEND_MODE_ORDER.length];
}

/** Alt+Shift+letter direct blend modes (Photoshop letters). */
export const BLEND_MODE_LETTERS: Record<string, string> = {
  N: 'normal',
  I: 'dissolve',
  K: 'darken',
  M: 'multiply',
  B: 'color-burn',
  A: 'linear-burn',
  G: 'lighten',
  S: 'screen',
  D: 'color-dodge',
  W: 'linear-dodge',
  O: 'overlay',
  F: 'soft-light',
  H: 'hard-light',
  V: 'vivid-light',
  J: 'linear-light',
  Z: 'pin-light',
  L: 'hard-mix',
  E: 'difference',
  X: 'exclusion',
  U: 'hue',
  T: 'saturation',
  C: 'color',
  Y: 'luminosity',
};

export function blendModeForLetter(letter: string): string | null {
  return BLEND_MODE_LETTERS[letter.toUpperCase()] ?? null;
}

/** Shell bindings the Image defaults must not steal; conflicts are
 * resolved by the shell winning outside the panel and the panel
 * binding applying only while the Image panel is focused. */
export const SHELL_BINDINGS = [
  'Ctrl+K',
  'Ctrl+P',
  'Ctrl+S',
  'Ctrl+W',
  'Ctrl+T',
  'Ctrl+Tab',
  'Ctrl+Shift+P',
  'Ctrl+`',
  'Ctrl+B',
  'Ctrl+J',
  'Ctrl+,',
  'Ctrl+/',
  'Ctrl+F',
  'Ctrl+H',
  'Ctrl+R',
  'Ctrl+Z',
  'Ctrl+Shift+Z',
  'Ctrl+A',
  'Ctrl+C',
  'Ctrl+V',
  'Ctrl+X',
  'Tab',
  'F',
];

export function shortcutConflicts(
  catalogue: ShortcutBinding[] = SHORTCUT_CATALOGUE,
  shellBindings: string[] = SHELL_BINDINGS,
) {
  const shell = new Set(shellBindings.map((k) => k.toLowerCase()));
  const seen = new Map<string, string[]>();
  for (const binding of catalogue) {
    const key = binding.keys.toLowerCase();
    seen.set(key, [...(seen.get(key) ?? []), binding.command]);
  }
  return {
    shellConflicts: catalogue
      .filter((b) => shell.has(b.keys.toLowerCase()))
      .map((b) => ({
        command: b.command,
        keys: b.keys,
        resolution:
          'Panel-scoped: applies while the Image panel is focused; shell binding wins elsewhere.',
      })),
    duplicateKeys: [...seen.entries()]
      .filter(([, commands]) => commands.length > 1)
      .map(([keys, commands]) => ({ keys, commands })),
  };
}

export function searchShortcuts(query: string, catalogue: ShortcutBinding[] = SHORTCUT_CATALOGUE) {
  const q = fold(query.trim());
  if (!q) return catalogue;
  return catalogue.filter(
    (b) =>
      fold(b.label).includes(q) ||
      fold(b.group).includes(q) ||
      b.command.includes(q) ||
      fold(b.keys).includes(q),
  );
}

/** Validate a user shortcut set against the catalogue (rebinding). */
export function validateShortcutSet(overrides: Record<string, string>) {
  const known = new Set(SHORTCUT_CATALOGUE.map((b) => b.command));
  const errors: string[] = [];
  const byKeys = new Map<string, string>();
  for (const [command, keys] of Object.entries(overrides)) {
    if (!known.has(command)) errors.push(`Unknown command: ${command}`);
    if (!keys.trim()) errors.push(`Empty binding for ${command}`);
    const clash = byKeys.get(keys.toLowerCase());
    if (clash && clash !== command) errors.push(`"${keys}" bound to both ${clash} and ${command}`);
    byKeys.set(keys.toLowerCase(), command);
  }
  return { ok: errors.length === 0, errors, count: Object.keys(overrides).length };
}
