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
export { addGuide } from '../../../packages/client/src/lib/add-guide';
export { addSection } from '../../../packages/client/src/lib/add-section';
export { clampZoom } from '../../document/components/document/wysiwyg-extensions';
export { collapseAllOutline } from '../../../packages/client/src/lib/collapse-all-outline';
export { collapseAllSections } from '../../../packages/client/src/lib/collapse-all-sections';
export { deleteGuide } from '../../image/functions/image-canvas';
export { fitZoomPercent } from '../../../packages/client/src/lib/fit-zoom-percent';
export { grayscaleFilter } from '../../../packages/client/src/lib/grayscale-filter';
export { moveGuide } from '../../image/functions/image-canvas';
export { moveSection } from '../../../packages/client/src/lib/move-section';
export { moveSlide } from '../../../packages/client/src/lib/move-slide';
export { normalizeViewSettings } from './normalize-view-settings';
export { notesPageModel } from '../../../packages/client/src/lib/notes-page-model';
export { outlineDemote } from '../../../packages/client/src/lib/outline-demote';
export { outlineLines } from '../../../packages/client/src/lib/outline-lines';
export { outlinePromote } from '../../../packages/client/src/lib/outline-promote';
export { readingViewModel } from '../../../packages/client/src/lib/reading-view-model';
export { recolourGuide } from '../../../packages/client/src/lib/recolour-guide';
export { removeSection } from '../../../packages/client/src/lib/remove-section';
export { renameSection } from '../../../packages/client/src/lib/rename-section';
export { sectionList } from '../../../packages/client/src/lib/section-list';
export { setOutlineCollapsed } from '../../../packages/client/src/lib/set-outline-collapsed';
export { setSectionCollapsed } from '../../../packages/client/src/lib/set-section-collapsed';
export { setShapeGrayscale } from '../../../packages/client/src/lib/set-shape-grayscale';
export { setViewSettings } from '../../../packages/client/src/lib/set-view-settings';
export { sorterCells } from '../../../packages/client/src/lib/sorter-cells';
export { statusBarModel } from '../../../packages/client/src/lib/status-bar-model';
export { zoomLinks } from '../../../packages/client/src/lib/zoom-links';
export { zoomToSelectionPercent } from '../../../packages/client/src/lib/zoom-to-selection-percent';
