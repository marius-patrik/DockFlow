import type { Vec, VectorDocument } from './model';

export interface ViewState {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export type RulerUnit = VectorDocument['viewPrefs']['rulerUnit'];

export interface RulerTick {
  /** Position in document points. */
  position: number;
  /** Label in ruler units relative to the origin ('' for minor ticks). */
  label: string;
  major: boolean;
}

export interface GridLine {
  orientation: 'horizontal' | 'vertical';
  position: number;
  major: boolean;
}

export interface NavigatorGeometry {
  /** Thumbnail scale (document points -> thumbnail px). */
  scale: number;
  /** Visible-region rect inside the thumbnail, px. */
  viewRect: { x: number; y: number; width: number; height: number };
}

export interface PreviewStatus {
  mode: 'gpu' | 'cpu' | 'outline';
  /** Effective renderer after fallback. */
  effective: 'webgpu' | 'canvas2d' | 'outline';
  note: string;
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
export { panView } from './pan-view';
export { zoomAtPoint } from './zoom-at-point';
