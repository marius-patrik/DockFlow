/** View engine (slice 21, §11): presentation/master views, outline,
 * sorter, notes page, reading, ruler/grid/guides, zoom, colour mode,
 * sections and zoom links. Pure; the panel and server share it. */

export const VIEW_MODES = [
  'normal',
  'outline',
  'sorter',
  'notesPage',
  'reading',
  'slideShow',
  'slideMaster',
  'handoutMaster',
  'notesMaster',
] as const;

export type ViewMode = (typeof VIEW_MODES)[number];

export const ZOOM_PRESETS = [50, 66, 100, 200] as const;

export const GRAYSCALE_SETTINGS = [
  'automatic',
  'grayscale',
  'lightGrayscale',
  'inverseGrayscale',
  'black',
  'white',
  'blackWithGrayscaleFill',
  'whiteWithBlackFill',
  'dontShow',
] as const;

export type GrayscaleSetting = (typeof GRAYSCALE_SETTINGS)[number];

/* ---------------- Outline (§11.1) ---------------- */

export interface OutlineLine {
  slideIndex: number;
  slideId: string;
  shapeId: string;
  lineIndex: number;
  level: number;
  text: string;
  isTitle: boolean;
  hidden: boolean;
  collapsed: boolean;
}

/* ---------------- Sorter / notes page / reading (§11.1) ---------------- */

export interface SorterCell {
  slideIndex: number;
  slideId: string;
  title: string;
  hidden: boolean;
  section: string;
  hasTransition: boolean;
  animationCount: number;
  timingMs: number;
  commentCount: number;
}

export interface SnapResult {
  x: number;
  y: number;
  snappedX: string;
  snappedY: string;
}

/* ---------------- Sections & Zoom (§11.4) ---------------- */

export interface SectionInfo {
  name: string;
  slideIndexes: number[];
  count: number;
  collapsed: boolean;
}

export interface ZoomLink {
  slideIndex: number;
  shapeId: string;
  kind: 'zoomSlide' | 'zoomSection' | 'zoomSummary';
  target: string;
  returnToZoom: boolean;
}
export { normalizeViewSettings } from './normalize-view-settings';
