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
export { addGuide } from '@dockflow/lib/add-guide';
export { addSection } from '@dockflow/lib/add-section';
export { collapseAllOutline } from '@dockflow/lib/collapse-all-outline';
export { collapseAllSections } from '@dockflow/lib/collapse-all-sections';
export { clampZoom } from '@dockflow/lib/components/document/document/wysiwyg-extensions';
export { fitZoomPercent } from '@dockflow/lib/fit-zoom-percent';
export { grayscaleFilter } from '@dockflow/lib/grayscale-filter';
export { deleteGuide, moveGuide } from '@dockflow/lib/image/image-canvas';
export { moveSlide } from '@dockflow/lib/move-slide';
export { notesPageModel } from '@dockflow/lib/notes-page-model';
export { outlineDemote } from '@dockflow/lib/outline-demote';
export { outlineLines } from '@dockflow/lib/outline-lines';
export { outlinePromote } from '@dockflow/lib/outline-promote';
export { readingViewModel } from '@dockflow/lib/reading-view-model';
export { recolourGuide } from '@dockflow/lib/recolour-guide';
export { removeSection } from '@dockflow/lib/remove-section';
export { renameSection } from '@dockflow/lib/rename-section';
export { sectionList } from '@dockflow/lib/section-list';
export { setOutlineCollapsed } from '@dockflow/lib/set-outline-collapsed';
export { setSectionCollapsed } from '@dockflow/lib/set-section-collapsed';
export { setShapeGrayscale } from '@dockflow/lib/set-shape-grayscale';
export { setViewSettings } from '@dockflow/lib/set-view-settings';
export { normalizeViewSettings } from '@dockflow/lib/slide/normalize-view-settings';
export { sorterCells } from '@dockflow/lib/sorter-cells';
export { statusBarModel } from '@dockflow/lib/status-bar-model';
export { zoomLinks } from '@dockflow/lib/zoom-links';
export { zoomToSelectionPercent } from '@dockflow/lib/zoom-to-selection-percent';
