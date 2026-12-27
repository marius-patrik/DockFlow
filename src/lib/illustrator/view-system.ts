import { paintBaseColor } from './appearance';
import {
  type GuideDef,
  newId,
  nodeBounds,
  type PerspectiveGrid,
  type Vec,
  type VectorDocument,
  type VectorNode,
  solidPaint,
  strokeItem,
  translateNode,
} from './model';
import { planePoint, planeQuad, UNIT_TO_PT } from './perspective';

/**
 * View system (parity §18): rulers, grid, guides, pixel snapping, zoom /
 * hand / rotation / navigator math, Info readout, Define Perspective
 * Grid validation + presets, in-plane perspective moves. Pure functions;
 * junk numeric input is clamped so outputs are always finite.
 */

export interface ViewState {
  scale: number;
  offsetX: number;
  offsetY: number;
}

const finite = (v: number, fallback: number): number => (Number.isFinite(v) ? v : fallback);
const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, finite(v, lo)));
export const clampScale = (scale: number): number => clamp(scale, 0.01, 64);

/* ------------------------------------------------------------------ */
/* Rulers                                                              */
/* ------------------------------------------------------------------ */

export type RulerUnit = VectorDocument['viewPrefs']['rulerUnit'];

/** Nice major-step (in ruler units) whose screen spacing is >= 48px. */
export function rulerStep(unit: RulerUnit, scale: number): number {
  const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000];
  const ptPerUnit = UNIT_TO_PT[unit] ?? 1;
  for (const step of steps) {
    if (step * ptPerUnit * clampScale(scale) >= 48) return step;
  }
  return 1000;
}

export interface RulerTick {
  /** Position in document points. */
  position: number;
  /** Label in ruler units relative to the origin ('' for minor ticks). */
  label: string;
  major: boolean;
}

/**
 * Ticks covering [startPt, endPt] (document points). Major ticks carry
 * labels measured from `originPt` (global origin, or the active
 * artboard's corner for artboard rulers); 4 minor ticks per major.
 */
export function rulerTicks(
  startPt: number,
  endPt: number,
  unit: RulerUnit,
  originPt: number,
  scale: number,
): RulerTick[] {
  const ptPerUnit = UNIT_TO_PT[unit] ?? 1;
  const majorPt = rulerStep(unit, scale) * ptPerUnit;
  const minorPt = majorPt / 5;
  const lo = Math.min(finite(startPt, 0), finite(endPt, 0));
  const hi = Math.max(finite(startPt, 0), finite(endPt, 0));
  const origin = finite(originPt, 0);
  const ticks: RulerTick[] = [];
  const first = Math.ceil((lo - origin) / minorPt);
  const last = Math.floor((hi - origin) / minorPt);
  for (let i = first; i <= last && ticks.length < 2000; i++) {
    const position = origin + i * minorPt;
    const major = ((i % 5) + 5) % 5 === 0;
    const value = (position - origin) / ptPerUnit;
    ticks.push({
      position,
      major,
      label: major ? String(Math.round(value * 100) / 100) : '',
    });
  }
  return ticks;
}

/** Ruler origin for the document: global origin or active artboard corner. */
export function rulerOrigin(doc: VectorDocument): Vec {
  if (doc.viewPrefs.globalRulers) return doc.viewPrefs.rulerOrigin;
  const board =
    doc.artboards.find((b) => b.id === doc.activeArtboardId) ?? doc.artboards[0];
  return board ? { x: board.x, y: board.y } : doc.viewPrefs.rulerOrigin;
}

/* ------------------------------------------------------------------ */
/* Grid + guides                                                       */
/* ------------------------------------------------------------------ */

export interface GridLine {
  orientation: 'horizontal' | 'vertical';
  position: number;
  major: boolean;
}

/** Grid lines inside a rect; subdivisions split each spacing cell. */
export function gridLines(
  rect: { x: number; y: number; width: number; height: number },
  spacing: number,
  subdivisions: number,
): GridLine[] {
  const cell = clamp(spacing, 1, 10000);
  const subs = Math.round(clamp(subdivisions, 1, 50));
  const minor = cell / subs;
  const lines: GridLine[] = [];
  const axis = (
    orientation: GridLine['orientation'],
    start: number,
    end: number,
  ): void => {
    const first = Math.ceil(start / minor);
    const last = Math.floor(end / minor);
    for (let i = first; i <= last && lines.length < 4000; i++) {
      lines.push({ orientation, position: i * minor, major: ((i % subs) + subs) % subs === 0 });
    }
  };
  axis('vertical', rect.x, rect.x + rect.width);
  axis('horizontal', rect.y, rect.y + rect.height);
  return lines;
}

/** Make Guides: edge + centre guides from the selection bounds. */
export function guidesFromSelection(doc: VectorDocument, nodeIds: string[]): GuideDef[] {
  const selected = doc.nodes.filter((n) => nodeIds.includes(n.id));
  if (selected.length === 0) return [];
  const bounds = selected.map((n) => nodeBounds(n));
  const minX = Math.min(...bounds.map((b) => b.x));
  const maxX = Math.max(...bounds.map((b) => b.x + b.width));
  const minY = Math.min(...bounds.map((b) => b.y));
  const maxY = Math.max(...bounds.map((b) => b.y + b.height));
  const guides: GuideDef[] = [];
  for (const position of [minX, (minX + maxX) / 2, maxX]) {
    guides.push({ id: newId('guide'), orientation: 'vertical', position });
  }
  for (const position of [minY, (minY + maxY) / 2, maxY]) {
    guides.push({ id: newId('guide'), orientation: 'horizontal', position });
  }
  return guides;
}

/** Release Guides: guides become plain path artwork (locked guides stay). */
export function releaseGuides(doc: VectorDocument): VectorDocument {
  if (doc.viewPrefs.guidesLocked) return doc;
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
  const paths: VectorNode[] = doc.guides.map((guide) => {
    const points =
      guide.points ??
      (guide.orientation === 'vertical'
        ? [
            { x: guide.position, y: board.y },
            { x: guide.position, y: board.y + board.height },
          ]
        : [
            { x: board.x, y: guide.position },
            { x: board.x + board.width, y: guide.position },
          ]);
    return {
      kind: 'path',
      id: newId('released-guide'),
      name: 'Released guide',
      subpaths: [
        { closed: guide.closed ?? false, anchors: points.map((point) => ({ point })) },
      ],
      appearance: { items: [strokeItem(solidPaint(doc.viewPrefs.guideColor), 0.75)], opacity: 1 },
      visible: true,
      locked: false,
    };
  });
  return { ...doc, guides: [], nodes: [...doc.nodes, ...paths] };
}

/** Guide dropped from a ruler: screen position -> document guide. */
export function guideFromRuler(
  axis: 'horizontal' | 'vertical',
  screenPosition: number,
  view: ViewState,
): GuideDef {
  const scale = clampScale(view.scale);
  const position =
    axis === 'vertical'
      ? (finite(screenPosition, 0) - view.offsetX) / scale
      : (finite(screenPosition, 0) - view.offsetY) / scale;
  return { id: newId('guide'), orientation: axis, position };
}

/* ------------------------------------------------------------------ */
/* Pixel grid                                                          */
/* ------------------------------------------------------------------ */

export const snapToPixel = (value: number): number => Math.round(finite(value, 0));

/** Translate a node so its bounds land on whole pixels (point = pixel at 72dpi export). */
export function alignNodeToPixelGrid(node: VectorNode): VectorNode {
  const bounds = nodeBounds(node);
  return translateNode(node, snapToPixel(bounds.x) - bounds.x, snapToPixel(bounds.y) - bounds.y);
}

/* ------------------------------------------------------------------ */
/* Zoom / hand / rotation / navigator                                  */
/* ------------------------------------------------------------------ */

/** Zoom keeping the document point under `screenPoint` stationary. */
export function zoomAtPoint(view: ViewState, screenPoint: Vec, factor: number): ViewState {
  const scale = clampScale(view.scale * clamp(factor, 0.05, 20));
  const ratio = scale / clampScale(view.scale);
  return {
    scale,
    offsetX: screenPoint.x - (screenPoint.x - view.offsetX) * ratio,
    offsetY: screenPoint.y - (screenPoint.y - view.offsetY) * ratio,
  };
}

/** Zoom tool marquee: fit the dragged screen rect into the viewport. */
export function zoomMarquee(
  view: ViewState,
  rect: { x: number; y: number; width: number; height: number },
  viewport: { width: number; height: number },
): ViewState {
  const scale0 = clampScale(view.scale);
  const docRect = {
    x: (rect.x - view.offsetX) / scale0,
    y: (rect.y - view.offsetY) / scale0,
    width: Math.max(1, Math.abs(rect.width)) / scale0,
    height: Math.max(1, Math.abs(rect.height)) / scale0,
  };
  const scale = clampScale(
    Math.min(viewport.width / docRect.width, viewport.height / docRect.height),
  );
  return {
    scale,
    offsetX: (viewport.width - docRect.width * scale) / 2 - docRect.x * scale,
    offsetY: (viewport.height - docRect.height * scale) / 2 - docRect.y * scale,
  };
}

/** Scrubby zoom: horizontal drag distance maps exponentially to scale. */
export function scrubbyZoom(
  view: ViewState,
  anchorScreen: Vec,
  dragDx: number,
): ViewState {
  return zoomAtPoint(view, anchorScreen, Math.exp(clamp(dragDx, -600, 600) / 240));
}

/** Intermediate views for animated zoom (ease-out cubic). */
export function animatedZoomSteps(from: ViewState, to: ViewState, steps = 8): ViewState[] {
  const count = Math.round(clamp(steps, 1, 60));
  const out: ViewState[] = [];
  for (let i = 1; i <= count; i++) {
    const t = 1 - (1 - i / count) ** 3;
    out.push({
      scale: from.scale + (to.scale - from.scale) * t,
      offsetX: from.offsetX + (to.offsetX - from.offsetX) * t,
      offsetY: from.offsetY + (to.offsetY - from.offsetY) * t,
    });
  }
  return out;
}

/** Hand tool pan by a screen-space delta. */
export const panView = (view: ViewState, dx: number, dy: number): ViewState => ({
  scale: clampScale(view.scale),
  offsetX: view.offsetX + finite(dx, 0),
  offsetY: view.offsetY + finite(dy, 0),
});

/** Rotate a screen point around the viewport centre by the view rotation. */
export function rotateViewPoint(point: Vec, centre: Vec, angleDeg: number): Vec {
  const rad = (clamp(angleDeg, -360, 360) * Math.PI) / 180;
  const dx = point.x - centre.x;
  const dy = point.y - centre.y;
  return {
    x: centre.x + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: centre.y + dx * Math.sin(rad) + dy * Math.cos(rad),
  };
}

export interface NavigatorGeometry {
  /** Thumbnail scale (document points -> thumbnail px). */
  scale: number;
  /** Visible-region rect inside the thumbnail, px. */
  viewRect: { x: number; y: number; width: number; height: number };
}

/** Navigator thumbnail geometry for the document bounds + current view. */
export function navigatorGeometry(
  docBounds: { x: number; y: number; width: number; height: number },
  view: ViewState,
  viewport: { width: number; height: number },
  thumb: { width: number; height: number },
): NavigatorGeometry {
  const scale = Math.min(
    thumb.width / Math.max(1, docBounds.width),
    thumb.height / Math.max(1, docBounds.height),
  );
  const viewScale = clampScale(view.scale);
  const visible = {
    x: -view.offsetX / viewScale,
    y: -view.offsetY / viewScale,
    width: viewport.width / viewScale,
    height: viewport.height / viewScale,
  };
  return {
    scale,
    viewRect: {
      x: (visible.x - docBounds.x) * scale,
      y: (visible.y - docBounds.y) * scale,
      width: visible.width * scale,
      height: visible.height * scale,
    },
  };
}

/** Click/drag in the navigator: centre the view on that document point. */
export function navigatorCentre(
  docBounds: { x: number; y: number; width: number; height: number },
  thumbPoint: Vec,
  geometry: NavigatorGeometry,
  view: ViewState,
  viewport: { width: number; height: number },
): ViewState {
  const docPoint = {
    x: docBounds.x + thumbPoint.x / Math.max(1e-6, geometry.scale),
    y: docBounds.y + thumbPoint.y / Math.max(1e-6, geometry.scale),
  };
  const scale = clampScale(view.scale);
  return {
    scale,
    offsetX: viewport.width / 2 - docPoint.x * scale,
    offsetY: viewport.height / 2 - docPoint.y * scale,
  };
}

/* ------------------------------------------------------------------ */
/* Preview modes + Info                                                */
/* ------------------------------------------------------------------ */

export interface PreviewStatus {
  mode: 'gpu' | 'cpu' | 'outline';
  /** Effective renderer after fallback. */
  effective: 'webgpu' | 'canvas2d' | 'outline';
  note: string;
}

export function previewStatus(
  mode: VectorDocument['viewPrefs']['previewMode'],
  webgpuAvailable: boolean,
): PreviewStatus {
  if (mode === 'outline') {
    return { mode, effective: 'outline', note: 'Outline preview: paths only, no fills' };
  }
  if (mode === 'gpu' && webgpuAvailable) {
    return { mode, effective: 'webgpu', note: 'GPU preview (WebGPU renderer)' };
  }
  if (mode === 'gpu') {
    return { mode, effective: 'canvas2d', note: 'GPU unavailable — CPU preview fallback' };
  }
  return { mode, effective: 'canvas2d', note: 'CPU preview (Canvas2D renderer)' };
}

export interface InfoReadout {
  cursor: Vec | null;
  cursorLabel: string;
  selectionBounds: { x: number; y: number; width: number; height: number } | null;
  selectionLabel: string;
  /** Fill colour of the topmost visible node under the cursor. */
  colourUnderCursor: string | null;
  colourNodeName: string | null;
}

export function infoReadout(
  doc: VectorDocument,
  cursor: Vec | null,
  selectedIds: string[],
): InfoReadout {
  const unit = doc.viewPrefs.rulerUnit;
  const ptPerUnit = UNIT_TO_PT[unit] ?? 1;
  const fmt = (pt: number): string => `${Math.round((pt / ptPerUnit) * 100) / 100} ${unit}`;
  const selected = doc.nodes.filter((n) => selectedIds.includes(n.id));
  let selectionBounds: InfoReadout['selectionBounds'] = null;
  if (selected.length > 0) {
    const bounds = selected.map((n) => nodeBounds(n));
    const minX = Math.min(...bounds.map((b) => b.x));
    const minY = Math.min(...bounds.map((b) => b.y));
    selectionBounds = {
      x: minX,
      y: minY,
      width: Math.max(...bounds.map((b) => b.x + b.width)) - minX,
      height: Math.max(...bounds.map((b) => b.y + b.height)) - minY,
    };
  }
  let colourUnderCursor: string | null = null;
  let colourNodeName: string | null = null;
  if (cursor) {
    for (let i = doc.nodes.length - 1; i >= 0; i--) {
      const node = doc.nodes[i];
      if (!node.visible) continue;
      const b = nodeBounds(node);
      if (
        cursor.x >= b.x &&
        cursor.x <= b.x + b.width &&
        cursor.y >= b.y &&
        cursor.y <= b.y + b.height
      ) {
        const fill = node.appearance.items.find((item) => item.kind === 'fill' && item.visible);
        colourUnderCursor = fill ? paintBaseColor(fill.paint, doc.swatches) : null;
        colourNodeName = node.name;
        break;
      }
    }
  }
  return {
    cursor,
    cursorLabel: cursor ? `X ${fmt(cursor.x)} · Y ${fmt(cursor.y)}` : 'X — · Y —',
    selectionBounds,
    selectionLabel: selectionBounds
      ? `W ${fmt(selectionBounds.width)} · H ${fmt(selectionBounds.height)}`
      : 'No selection',
    colourUnderCursor,
    colourNodeName,
  };
}

/* ------------------------------------------------------------------ */
/* Perspective: define / presets / handles / in-plane moves            */
/* ------------------------------------------------------------------ */

/** Define Perspective Grid dialog validation: every field clamped sane. */
export function definePerspectiveGrid(
  grid: PerspectiveGrid,
  patch: Partial<PerspectiveGrid>,
): PerspectiveGrid {
  const next = { ...grid, ...patch };
  return {
    ...next,
    horizonY: clamp(next.horizonY, -10000, 10000),
    spacing: clamp(next.spacing, 4, 1000),
    scale: clamp(next.scale, 0.05, 20),
    viewingAngle: clamp(next.viewingAngle, 1, 179),
    viewingDistance: clamp(next.viewingDistance, 10, 100000),
    opacity: clamp(next.opacity, 0, 1),
    vanishingLeft: {
      x: clamp(next.vanishingLeft?.x ?? -400, -100000, 100000),
      y: clamp(next.vanishingLeft?.y ?? next.horizonY, -100000, 100000),
    },
    vanishingRight: {
      x: clamp(next.vanishingRight?.x ?? 1200, -100000, 100000),
      y: clamp(next.vanishingRight?.y ?? next.horizonY, -100000, 100000),
    },
    vanishingVertical: {
      x: clamp(next.vanishingVertical?.x ?? 400, -100000, 100000),
      y: clamp(next.vanishingVertical?.y ?? -900, -100000, 100000),
    },
  };
}

export function savePerspectivePreset(
  doc: VectorDocument,
  name: string,
): VectorDocument {
  const clean = name.trim().slice(0, 80) || 'Perspective preset';
  const presets = (doc.perspectivePresets ?? []).filter((p) => p.name !== clean);
  presets.push({
    id: newId('perspective-preset'),
    name: clean,
    grid: { ...doc.perspective, presetName: clean },
  });
  return { ...doc, perspectivePresets: presets };
}

export function applyPerspectivePreset(
  doc: VectorDocument,
  presetId: string,
): VectorDocument {
  const preset = (doc.perspectivePresets ?? []).find((p) => p.id === presetId);
  if (!preset || doc.perspective.locked) return doc;
  return { ...doc, perspective: definePerspectiveGrid(doc.perspective, preset.grid) };
}

export function deletePerspectivePreset(
  doc: VectorDocument,
  presetId: string,
): VectorDocument {
  return {
    ...doc,
    perspectivePresets: (doc.perspectivePresets ?? []).filter((p) => p.id !== presetId),
  };
}

/**
 * Move a vanishing point / horizon handle. Locked grid refuses all
 * moves; lock-station-point keeps the horizon (station height) fixed
 * while vanishing points slide along it.
 */
export function movePerspectiveHandle(
  grid: PerspectiveGrid,
  handle: 'left' | 'right' | 'vertical' | 'horizon',
  to: Vec,
): PerspectiveGrid {
  if (grid.locked) return grid;
  const point = { x: clamp(to.x, -100000, 100000), y: clamp(to.y, -100000, 100000) };
  if (handle === 'horizon') {
    if (grid.lockStationPoint) return grid;
    const dy = point.y - grid.horizonY;
    return definePerspectiveGrid(grid, {
      horizonY: point.y,
      vanishingLeft: { ...grid.vanishingLeft, y: grid.vanishingLeft.y + dy },
      vanishingRight: { ...grid.vanishingRight, y: grid.vanishingRight.y + dy },
    });
  }
  const key =
    handle === 'left'
      ? 'vanishingLeft'
      : handle === 'right'
        ? 'vanishingRight'
        : 'vanishingVertical';
  const moved = grid.lockStationPoint && handle !== 'vertical'
    ? { x: point.x, y: grid[key].y }
    : point;
  return definePerspectiveGrid(grid, { [key]: moved });
}

/**
 * Perspective Selection: move/scale artwork within its plane. The delta
 * is expressed in plane units (u right, v up); geometry translates by
 * the plane-axis vectors at the object's centre, scale grows bounds
 * around the centre along the same axes (uniform approximation).
 */
export function moveInPlane(
  node: VectorNode,
  grid: PerspectiveGrid,
  plane: PerspectiveGrid['activePlane'],
  artboard: { x: number; y: number; width: number; height: number },
  du: number,
  dv: number,
  scaleFactor = 1,
): VectorNode {
  const quad = planeQuad(grid, plane, artboard);
  const centre = planePoint(quad, 0.5, 0.5);
  const uAxis = planePoint(quad, 0.6, 0.5);
  const vAxis = planePoint(quad, 0.5, 0.6);
  const dx = (uAxis.x - centre.x) * clamp(du, -10, 10) * 10 +
    (vAxis.x - centre.x) * clamp(dv, -10, 10) * 10;
  const dy = (uAxis.y - centre.y) * clamp(du, -10, 10) * 10 +
    (vAxis.y - centre.y) * clamp(dv, -10, 10) * 10;
  const moved = translateNode(node, dx, dy);
  const factor = clamp(scaleFactor, 0.05, 20);
  if (factor === 1) return moved;
  const bounds = nodeBounds(moved);
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const scalePoint = (p: Vec): Vec => ({
    x: cx + (p.x - cx) * factor,
    y: cy + (p.y - cy) * factor,
  });
  if (moved.kind === 'path') {
    return {
      ...moved,
      subpaths: moved.subpaths.map((sp) => ({
        ...sp,
        anchors: sp.anchors.map((a) => ({
          ...a,
          point: scalePoint(a.point),
          inHandle: a.inHandle ? scalePoint(a.inHandle) : undefined,
          outHandle: a.outHandle ? scalePoint(a.outHandle) : undefined,
        })),
      })),
    };
  }
  return moved;
}

export const VIEW_CATALOGUE = [
  { id: 'rulers', label: 'Rulers (global/artboard, unit, origin)' },
  { id: 'grid', label: 'Grid (spacing, subdivisions, colour, in front/back)' },
  { id: 'guides', label: 'Guides (make/release/clear/lock, drag from ruler)' },
  { id: 'pixel', label: 'Snap to pixel, pixel preview, align new objects' },
  { id: 'trim', label: 'Trim view + presentation mode' },
  { id: 'preview', label: 'Outline / GPU / CPU preview with fallback status' },
  { id: 'zoom', label: 'Zoom tool: click, Alt-click, marquee, scrubby, animated' },
  { id: 'hand', label: 'Hand tool pan + navigator thumbnail' },
  { id: 'rotation', label: 'View rotation + reset' },
  { id: 'info', label: 'Info panel: cursor, selection, colour under cursor' },
  { id: 'perspective-define', label: 'Define Perspective Grid dialog fields' },
  { id: 'perspective-presets', label: 'Perspective presets, lock grid/station point' },
  { id: 'perspective-handles', label: 'Vanishing point / horizon handles' },
  { id: 'perspective-selection', label: 'Perspective Selection move/scale in plane' },
] as const;
