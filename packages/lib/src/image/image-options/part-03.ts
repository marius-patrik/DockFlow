/** Part 3 of 4 — split from ../image-options.ts; entry re-exports all parts. */
import type { ToolOptionField, ToolOptionsDef } from '@dockflow/lib/image/image-options/part-01';
import { TOOL_OPTIONS_CATALOGUE } from '@dockflow/lib/image/image-options/part-02';

export type ToolOptionValues = Record<string, boolean | number | string>;
export type ToolOptionsState = Record<string, ToolOptionValues>;

export function toolOptionsDef(tool: string): ToolOptionsDef | null {
  return TOOL_OPTIONS_CATALOGUE.find((d) => d.tool === tool) ?? null;
}

export function defaultToolOptions(tool: string): ToolOptionValues {
  const def = toolOptionsDef(tool);
  if (!def) return {};
  return Object.fromEntries(def.fields.map((f) => [f.key, f.default]));
}

/** Clamp/validate one value against its field; junk falls back to default. */
export function normalizeOptionValue(
  field: ToolOptionField,
  value: unknown,
): boolean | number | string {
  switch (field.kind) {
    case 'toggle':
      return typeof value === 'boolean' ? value : field.default;
    case 'number': {
      const n = typeof value === 'number' && Number.isFinite(value) ? value : Number(field.default);
      return Math.min(field.max ?? n, Math.max(field.min ?? n, n));
    }
    case 'select':
      return typeof value === 'string' && field.options?.includes(value) ? value : field.default;
    case 'colour':
      return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
        ? value.toLowerCase()
        : field.default;
    default:
      return typeof value === 'string' ? value.slice(0, 200) : field.default;
  }
}

/** Whole-state junk repair: unknown tools/keys dropped, values clamped. */
export function normalizeToolOptionsState(raw: unknown): ToolOptionsState {
  const state: ToolOptionsState = {};
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  for (const def of TOOL_OPTIONS_CATALOGUE) {
    const values = (
      input[def.tool] && typeof input[def.tool] === 'object' ? input[def.tool] : {}
    ) as Record<string, unknown>;
    state[def.tool] = Object.fromEntries(
      def.fields.map((f) => [f.key, normalizeOptionValue(f, values[f.key])]),
    );
  }
  return state;
}

/** Only non-default values — the persisted form (options persist per tool). */
export function diffToolOptions(state: ToolOptionsState): ToolOptionsState {
  const diff: ToolOptionsState = {};
  for (const def of TOOL_OPTIONS_CATALOGUE) {
    const changed: ToolOptionValues = {};
    for (const f of def.fields) {
      const v = state[def.tool]?.[f.key];
      if (v !== undefined && v !== f.default) changed[f.key] = v;
    }
    if (Object.keys(changed).length) diff[def.tool] = changed;
  }
  return diff;
}

export function resetToolOptions(state: ToolOptionsState, tool?: string): ToolOptionsState {
  const next = normalizeToolOptionsState(state);
  if (tool) {
    if (toolOptionsDef(tool)) next[tool] = defaultToolOptions(tool);
    return next;
  }
  return normalizeToolOptionsState(null);
}

export function searchToolOptions(query: string): ToolOptionsDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return TOOL_OPTIONS_CATALOGUE;
  return TOOL_OPTIONS_CATALOGUE.filter(
    (d) =>
      d.tool.toLowerCase().includes(q) ||
      d.group.toLowerCase().includes(q) ||
      d.fields.some((f) => f.label.toLowerCase().includes(q)),
  );
}

// ------------------------------------------------------- §30 behaviour maths

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Selection operation on coverage masks (0/1 per pixel). */
export function combineSelectionMask(
  current: ArrayLike<number>,
  next: ArrayLike<number>,
  operation: string,
): Uint8Array {
  const out = new Uint8Array(Math.max(current.length, next.length));
  for (let i = 0; i < out.length; i++) {
    const a = (current[i] ?? 0) > 0;
    const b = (next[i] ?? 0) > 0;
    out[i] =
      operation === 'add'
        ? a || b
          ? 1
          : 0
        : operation === 'subtract'
          ? a && !b
            ? 1
            : 0
          : operation === 'intersect'
            ? a && b
              ? 1
              : 0
            : b
              ? 1
              : 0;
  }
  return out;
}

export const CROP_RATIO_PRESETS: Record<string, number | null> = {
  unconstrained: null,
  'original-ratio': null,
  '1:1': 1,
  '4:5': 4 / 5,
  '5:7': 5 / 7,
  '2:3': 2 / 3,
  '4:3': 4 / 3,
  '16:9': 16 / 9,
  custom: null,
};

/** Largest centred crop rect of the chosen ratio inside the canvas. */
export function cropRectForRatio(
  canvas: { width: number; height: number },
  preset: string,
  custom?: { width: number; height: number },
): Rect {
  let ratio = CROP_RATIO_PRESETS[preset] ?? null;
  if (preset === 'original-ratio') ratio = canvas.width / canvas.height;
  if (preset === 'custom' && custom && custom.width > 0 && custom.height > 0)
    ratio = custom.width / custom.height;
  if (!ratio) return { x: 0, y: 0, width: canvas.width, height: canvas.height };
  const width = Math.min(canvas.width, Math.round(canvas.height * ratio));
  const height = Math.min(canvas.height, Math.round(width / ratio));
  return {
    x: Math.round((canvas.width - width) / 2),
    y: Math.round((canvas.height - height) / 2),
    width,
    height,
  };
}

/** Straighten: angle that levels a dragged horizon line, clamped ±45°. */
export function straightenAngle(
  from: { x: number; y: number },
  to: { x: number; y: number },
): number {
  const deg = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  const levelled = deg > 90 ? deg - 180 : deg < -90 ? deg + 180 : deg;
  return Math.max(-45, Math.min(45, -levelled));
}

/** Brush dynamics: pressure (0–1) → effective size/opacity. */
export function brushDynamics(
  options: ToolOptionValues,
  pressure: number,
): { size: number; opacity: number } {
  const p = Math.max(0, Math.min(1, pressure));
  const size = Number(options.size ?? 30);
  const opacity = Number(options.opacity ?? 100);
  return {
    size: options.pressureSize ? Math.max(1, Math.round(size * p)) : size,
    opacity: options.pressureOpacity ? Math.round(opacity * p) : opacity,
  };
}

/** Smoothing: exponential pull of stroke points toward the previous point. */
export function smoothStrokePoints(
  points: { x: number; y: number }[],
  smoothingPercent: number,
): { x: number; y: number }[] {
  const k = Math.max(0, Math.min(100, smoothingPercent)) / 100;
  if (k === 0 || points.length < 2) return points.map((p) => ({ ...p }));
  const out: { x: number; y: number }[] = [{ ...points[0]! }];
  for (let i = 1; i < points.length; i++) {
    const prev = out[i - 1]!;
    out.push({
      x: prev.x + ((points[i]?.x ?? 0) - prev.x) * (1 - k),
      y: prev.y + ((points[i]?.y ?? 0) - prev.y) * (1 - k),
    });
  }
  return out;
}

/** Symmetry: mirror a dab point across the canvas axes per the option. */
export function symmetryPoints(
  point: { x: number; y: number },
  canvas: { width: number; height: number },
  symmetry: string,
): { x: number; y: number }[] {
  const pts = [{ ...point }];
  const mx = { x: canvas.width - point.x, y: point.y };
  const my = { x: point.x, y: canvas.height - point.y };
  if (symmetry === 'vertical' || symmetry === 'both') pts.push(mx);
  if (symmetry === 'horizontal' || symmetry === 'both') pts.push(my);
  if (symmetry === 'both') pts.push({ x: mx.x, y: my.y });
  if (symmetry === 'diagonal') pts.push({ x: point.y, y: point.x });
  return pts;
}

/** Move tool align: new positions aligning rects to the selection bounds. */
export function alignRects(rects: Rect[], align: string): Rect[] {
  if (!rects.length || align === 'none') return rects.map((r) => ({ ...r }));
  const minX = Math.min(...rects.map((r) => r.x));
  const maxX = Math.max(...rects.map((r) => r.x + r.width));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxY = Math.max(...rects.map((r) => r.y + r.height));
  return rects.map((r) => {
    const out = { ...r };
    if (align === 'left') out.x = minX;
    if (align === 'right') out.x = maxX - r.width;
    if (align === 'centre') out.x = Math.round((minX + maxX - r.width) / 2);
    if (align === 'top') out.y = minY;
    if (align === 'bottom') out.y = maxY - r.height;
    if (align === 'middle') out.y = Math.round((minY + maxY - r.height) / 2);
    return out;
  });
}

/** Move tool distribute: equal centre spacing along the chosen axis. */
export function distributeRects(rects: Rect[], distribute: string): Rect[] {
  if (rects.length < 3 || distribute === 'none') return rects.map((r) => ({ ...r }));
  const horizontal = ['left', 'centre', 'right'].includes(distribute);
  const centre = (r: Rect) => (horizontal ? r.x + r.width / 2 : r.y + r.height / 2);
  const order = rects.map((r, i) => ({ r, i })).sort((a, b) => centre(a.r) - centre(b.r));
  const first = centre(order[0]!.r);
  const last = centre(order[order.length - 1]!.r);
  const step = (last - first) / (order.length - 1);
  const out = rects.map((r) => ({ ...r }));
  order.forEach(({ r, i }, rank) => {
    const target = first + step * rank;
    if (horizontal) out[i]!.x = Math.round(target - r.width / 2);
    else out[i]!.y = Math.round(target - r.height / 2);
  });
  return out;
}

/** Zoom options: fit / fill / 100% / print size scale factors. */
export function zoomScale(
  mode: string,
  canvas: { width: number; height: number },
  viewport: { width: number; height: number },
  resolutionPpi = 72,
  screenPpi = 96,
): number {
  if (mode === '100%') return 1;
  if (mode === 'print-size') return screenPpi / Math.max(1, resolutionPpi);
  const sx = viewport.width / canvas.width;
  const sy = viewport.height / canvas.height;
  return mode === 'fill' ? Math.max(sx, sy) : Math.min(sx, sy);
}

/** Slice tool: fixed-size/ratio slice rect from a drag start point. */
export function sliceRect(
  start: { x: number; y: number },
  options: ToolOptionValues,
  canvas: { width: number; height: number },
): Rect {
  const w = Number(options.width ?? 0);
  const h = Number(options.height ?? 0);
  const width = options.style === 'fixed-size' && w > 0 ? w : canvas.width - start.x;
  const height =
    options.style === 'fixed-size' && h > 0
      ? h
      : options.style === 'fixed-ratio' && w > 0 && h > 0
        ? Math.round((width * h) / w)
        : canvas.height - start.y;
  return {
    x: Math.max(0, Math.min(start.x, canvas.width - 1)),
    y: Math.max(0, Math.min(start.y, canvas.height - 1)),
    width: Math.max(1, Math.min(width, canvas.width - start.x)),
    height: Math.max(1, Math.min(height, canvas.height - start.y)),
  };
}

// ---------------------------------------------------------------- §31 dialogs

export interface DialogDef {
  id: string;
  label: string;
  kind: 'dialog' | 'workspace';
  fields: string[];
  preview: 'live' | 'on-demand' | 'none';
  /** backed by a real procedure/panel surface vs stated status */
  available: boolean;
  status?: string | undefined;
}

export const dlg = (
  id: string,
  label: string,
  fields: string[],
  preview: DialogDef['preview'] = 'live',
  available = true,
  status?: string,
): DialogDef => ({ id, label, kind: 'dialog', fields, preview, available, status });
export const wsp = (
  id: string,
  label: string,
  fields: string[],
  available = true,
  status?: string,
): DialogDef => ({
  id,
  label,
  kind: 'workspace',
  fields,
  preview: 'live',
  available,
  status,
});

export const DIALOG_CATALOGUE: DialogDef[] = [
  dlg('image-size', 'Image Size', [
    'width',
    'height',
    'resolution',
    'resample',
    'fit-to',
    'file-size-estimate',
  ]),
  dlg('canvas-size', 'Canvas Size', ['width', 'height', 'anchor', 'relative', 'extension-colour']),
  dlg('new-document', 'New Document', [
    'presets',
    'width',
    'height',
    'resolution',
    'colour-mode',
    'bit-depth',
    'background',
  ]),
  dlg('open', 'Open', ['file', 'format', 'image-sequence']),
  dlg('fill', 'Fill', ['contents', 'pattern', 'mode', 'opacity', 'preserve-transparency']),
  dlg('stroke', 'Stroke', [
    'width',
    'colour',
    'location',
    'mode',
    'opacity',
    'preserve-transparency',
  ]),
  dlg('feather-selection', 'Feather Selection', ['radius']),
  dlg('modify-selection', 'Modify Selection', ['border', 'smooth', 'expand', 'contract', 'amount']),
  dlg('colour-picker', 'Colour Picker', [
    'hue',
    'saturation',
    'brightness',
    'rgb',
    'cmyk',
    'lab',
    'hex',
    'only-web-colours',
  ]),
  dlg('gradient-editor', 'Gradient Editor', [
    'stops',
    'midpoint',
    'smoothness',
    'gradient-type',
    'noise',
  ]),
  dlg('contour-editor', 'Contour Editor', ['points', 'corner']),
  dlg('preset-manager', 'Preset Manager', [
    'preset-type',
    'load',
    'append',
    'replace',
    'save-set',
    'rename',
    'delete',
    'thumbnail-size',
  ]),
  dlg('pattern-picker', 'Pattern Picker', ['pattern', 'scale', 'link-with-layer']),
  dlg('custom-shape-picker', 'Custom Shape Picker', ['shape', 'libraries']),
  dlg('layer-style', 'Layer Style', ['styles', 'blend-mode', 'opacity', 'contour', 'noise']),
  dlg('blending-options', 'Blending Options', [
    'blend-mode',
    'opacity',
    'fill-opacity',
    'knockout',
    'blend-if',
  ]),
  dlg('layer-properties', 'Layer Properties', ['name', 'colour']),
  dlg('new-layer', 'New Layer', [
    'name',
    'clipping-mask',
    'colour',
    'mode',
    'opacity',
    'fill-neutral-colour',
  ]),
  dlg('adjustment', 'Adjustment Properties', ['preset', 'auto', 'parameters'], 'live'),
  dlg('filter', 'Filter', ['parameters', 'preview-zoom', 'channel-preview'], 'live'),
  wsp('select-and-mask', 'Select and Mask', [
    'view-mode',
    'radius',
    'smooth',
    'feather',
    'contrast',
    'shift-edge',
    'output-to',
    'decontaminate-colours',
  ]),
  wsp('content-aware-fill', 'Content-Aware Fill', ['sampling-area', 'fill-settings', 'output-to']),
  wsp('liquify', 'Liquify', ['brush', 'density', 'pressure', 'rate', 'mask', 'reconstruct']),
  wsp('vanishing-point', 'Vanishing Point', ['planes', 'grid-size', 'heal', 'angle']),
  wsp('lens-correction', 'Lens Correction', [
    'camera-make',
    'lens-model',
    'distortion',
    'vignette',
    'chromatic-aberration',
  ]),
  wsp('adaptive-wide-angle', 'Adaptive Wide Angle', [
    'correction',
    'focal-length',
    'crop-factor',
    'scale',
  ]),
  wsp('perspective-warp', 'Perspective Warp', ['layout', 'warp', 'grid']),
  wsp('puppet-warp', 'Puppet Warp', ['pins', 'density', 'expansion', 'mode']),
  wsp('camera-raw', 'Camera Raw', [
    'profile',
    'white-balance',
    'exposure',
    'curves',
    'colour-mixer',
    'detail',
    'optics',
    'geometry',
    'effects',
    'calibration',
    'masks',
    'presets',
    'snapshots',
  ]),
  wsp('neural-filters', 'Neural Filters', ['filter', 'parameters', 'output']),
  wsp('filter-gallery', 'Filter Gallery', ['filters', 'parameters', 'preview-zoom']),
  wsp('blur-gallery', 'Blur Gallery', ['blur-type', 'pins', 'bokeh', 'motion-effects']),
  wsp('lighting-effects', 'Lighting Effects', ['lights', 'texture-channel', 'gloss', 'material']),
  dlg('hdr-toning', 'HDR Toning', [
    'method',
    'edge-glow',
    'tone-and-detail',
    'colour',
    'toning-curve',
  ]),
  dlg('merge-to-hdr', 'Merge to HDR', ['files', 'align', 'deghost', 'tone-in-camera-raw']),
  dlg('photomerge', 'Photomerge', [
    'files',
    'layout',
    'blend-images',
    'vignette-removal',
    'content-aware-fill-transparent',
  ]),
  wsp('sky-replacement', 'Sky Replacement', [
    'sky',
    'shift-edge',
    'fade-edge',
    'brightness',
    'temperature',
    'scale',
    'flip',
    'foreground-lighting',
  ]),
  dlg('print', 'Print', [
    'printer',
    'copies',
    'layout',
    'colour-handling',
    'printer-profile',
    'rendering-intent',
    'marks',
    'functions',
  ]),
  dlg('proof-setup', 'Proof Setup', [
    'device-to-simulate',
    'preserve-rgb-numbers',
    'rendering-intent',
    'black-point-compensation',
    'simulate-paper-colour',
  ]),
  dlg('colour-settings', 'Colour Settings', [
    'working-spaces',
    'colour-management-policies',
    'conversion-options',
    'advanced-controls',
  ]),
  dlg('assign-profile', 'Assign Profile', ['profile', 'dont-colour-manage']),
  dlg('convert-profile', 'Convert to Profile', [
    'destination-space',
    'engine',
    'intent',
    'black-point-compensation',
    'dither',
    'flatten',
  ]),
  dlg('indexed-colour', 'Indexed Colour', [
    'palette',
    'colours',
    'forced',
    'transparency',
    'dither',
    'amount',
  ]),
  dlg('duotone', 'Duotone Options', ['type', 'inks', 'curves', 'overprint-colours']),
  dlg('bitmap', 'Bitmap', ['resolution', 'method', 'angle', 'frequency', 'shape']),
  dlg('colour-table', 'Colour Table', ['palette', 'sort-by']),
  dlg('preferences', 'Preferences', [
    'general',
    'interface',
    'workspace',
    'tools',
    'history-cache',
    'file-handling',
    'performance',
    'cursors',
    'transparency-gamut',
    'units-rulers',
    'guides-grid-slices',
    'plugins',
    'type',
    '3d',
    'technology-previews',
  ]),
  dlg('keyboard-shortcuts', 'Keyboard Shortcuts and Menus', [
    'set',
    'shortcuts-for',
    'menus',
    'toolbar',
  ]),
  dlg('batch', 'Batch', ['set', 'action', 'source', 'destination', 'file-naming', 'errors']),
  dlg('image-processor', 'Image Processor', [
    'source',
    'destination',
    'file-types',
    'resize-to-fit',
    'run-action',
  ]),
  dlg('variables', 'Variables', ['variable-type', 'name', 'layer', 'data-sets']),
  dlg('data-sets', 'Data Sets', ['import', 'apply', 'export-as-files']),
  dlg('script-events-manager', 'Script Events Manager', [
    'enable-events',
    'photoshop-event',
    'script',
  ]),
  dlg(
    'plugin-manager',
    'Plug-in Manager',
    ['plugins', 'enable', 'marketplace'],
    'none',
    false,
    'declarative/sandboxed plugins only — no arbitrary native/UXP code',
  ),
  dlg('file-info', 'File Info', [
    'title',
    'author',
    'description',
    'keywords',
    'copyright',
    'camera-data',
    'origin',
  ]),
  dlg('measurement-scale', 'Measurement Scale', [
    'pixel-length',
    'logical-length',
    'logical-units',
  ]),
  dlg('count', 'Count', ['groups', 'marker-size', 'label-size']),
  dlg('notes', 'Notes', ['author', 'colour', 'text']),
  dlg('system-info', 'System Info', ['engine-version', 'gpu', 'memory', 'scratch-disks'], 'none'),
  dlg('missing-fonts', 'Missing Fonts', ['font', 'substitute', 'batch-resolve']),
  dlg('missing-links', 'Missing Links', ['link', 'relink', 'batch-resolve']),
  dlg('profile-mismatch', 'Profile Mismatch', [
    'embedded-profile',
    'working-space',
    'policy',
    'batch-resolve',
  ]),
];

export function searchDialogs(query: string): DialogDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return DIALOG_CATALOGUE;
  return DIALOG_CATALOGUE.filter(
    (d) => d.label.toLowerCase().includes(q) || d.fields.some((f) => f.includes(q)),
  );
}

/** Dialog session state machine: commit/cancel/reset with dirty tracking. */
export interface DialogSession {
  dialogId: string;
  initial: Record<string, unknown>;
  values: Record<string, unknown>;
  status: 'open' | 'committed' | 'cancelled';
}

export function openDialog(dialogId: string, initial: Record<string, unknown> = {}): DialogSession {
  if (!DIALOG_CATALOGUE.some((d) => d.id === dialogId))
    throw new Error(`Unknown dialog ${dialogId}`);
  return { dialogId, initial: { ...initial }, values: { ...initial }, status: 'open' };
}
