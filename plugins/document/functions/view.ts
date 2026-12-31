export const VIEW_MODES = [
  'print',
  'read',
  'web',
  'outline',
  'draft',
  'focus',
  'immersive',
] as const;

export type ViewMode = (typeof VIEW_MODES)[number];

export const ZOOM_FIT_MODES = [
  'percent',
  'fit-page',
  'text-width',
  'whole-page',
  'many-pages',
  'page-width',
  'one-page',
  'multiple-pages',
] as const;

export type ZoomFitMode = (typeof ZOOM_FIT_MODES)[number];

export const NAV_TABS = ['headings', 'pages', 'results'] as const;

export type NavTab = (typeof NAV_TABS)[number];

export const STATUS_ITEMS = [
  'page',
  'words',
  'proofing',
  'language',
  'track-changes',
  'section',
  'line-column',
  'locks',
] as const;

export type StatusItem = (typeof STATUS_ITEMS)[number];

export const BROWSE_KINDS = [
  'page',
  'section',
  'comment',
  'footnote',
  'endnote',
  'field',
  'table',
  'graphic',
  'heading',
  'edit',
] as const;

export type BrowseKind = (typeof BROWSE_KINDS)[number];

export interface GridSettings {
  spacingCm: number;
  originXCm: number;
  originYCm: number;
  snap: boolean;
}

export interface ImmersiveSettings {
  columnWidth: 'narrow' | 'moderate' | 'wide';
  pageColour: 'default' | 'sepia' | 'dark' | 'contrast';
  lineFocus: 0 | 1 | 3 | 5;
  textSpacing: 'normal' | 'loose' | 'very-loose';
  syllables: boolean;
  partsOfSpeech: boolean;
  pictureDictionary: boolean;
  readAloud: boolean;
}

export interface ViewSettings {
  mode: ViewMode;
  pageDark: boolean;
  rulers: boolean;
  verticalRuler: boolean;
  gridlines: boolean;
  grid: GridSettings;
  navigationPane: boolean;
  navTab: NavTab;
  navHeadingLevels: number;
  zoomFit: ZoomFitMode;
  manyPages: number;
  split: boolean;
  syncScroll: boolean;
  readColumns: 1 | 2;
  readTextSize: number;
  editInReadMode: boolean;
  outlineShowFormatting: boolean;
  outlineFirstLineOnly: boolean;
  outlineShowLevels: number;
  draftFont: boolean;
  styleAreaCm: number;
  immersive: ImmersiveSettings;
  statusItems: StatusItem[];
  browseKind: BrowseKind;
}

export const DEFAULT_VIEW_SETTINGS: ViewSettings = {
  mode: 'print',
  pageDark: false,
  rulers: false,
  verticalRuler: false,
  gridlines: false,
  grid: { spacingCm: 0.5, originXCm: 0, originYCm: 0, snap: false },
  navigationPane: false,
  navTab: 'headings',
  navHeadingLevels: 3,
  zoomFit: 'percent',
  manyPages: 4,
  split: false,
  syncScroll: true,
  readColumns: 2,
  readTextSize: 100,
  editInReadMode: false,
  outlineShowFormatting: true,
  outlineFirstLineOnly: false,
  outlineShowLevels: 9,
  draftFont: false,
  styleAreaCm: 0,
  immersive: {
    columnWidth: 'moderate',
    pageColour: 'default',
    lineFocus: 0,
    textSpacing: 'normal',
    syllables: false,
    partsOfSpeech: false,
    pictureDictionary: false,
    readAloud: false,
  },
  statusItems: ['page', 'words', 'proofing', 'language'],
  browseKind: 'page',
};

export interface OutlineEntry {
  index: number;
  level: number; // 1-9 heading, 0 body
  text: string;
  firstLine: string;
}

export interface DocNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
}

export const POS_LEXICON: Record<string, string> = {
  the: 'article',
  a: 'article',
  an: 'article',
  and: 'conjunction',
  or: 'conjunction',
  but: 'conjunction',
  of: 'preposition',
  in: 'preposition',
  on: 'preposition',
  to: 'preposition',
  for: 'preposition',
  with: 'preposition',
  is: 'verb',
  are: 'verb',
  was: 'verb',
  be: 'verb',
  i: 'pronoun',
  you: 'pronoun',
  he: 'pronoun',
  she: 'pronoun',
  it: 'pronoun',
  we: 'pronoun',
  they: 'pronoun',
};
export { adjacentBrowseTarget } from './adjacent-browse-target';
export { browseTargets } from './browse-targets';
export { immersiveTransform } from './immersive-transform';
export { navigationSearch } from './navigation-search';
export { normalizeViewSettings } from './normalize-view-settings';
export { outlineEntries } from './outline-entries';
export { outlineLevelAfter } from './outline-level-after';
export { outlineMoveTarget } from './outline-move-target';
export { pageEstimates } from './page-estimates';
export { rulerTicks } from './ruler-ticks';
export { statusStats } from './status-stats';
export { visibleOutline } from './visible-outline';
export { zoomFitPercent } from './zoom-fit-percent';
