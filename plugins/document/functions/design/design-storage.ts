import type { DocumentDesign, ThemeColours } from '@dockflow/lib/document-types';

export const SAVED_THEMES_STORAGE_KEY = 'dockflow-document-themes';

export const DEFAULT_DESIGN_STORAGE_KEY = 'dockflow-document-default-design';

export interface SavedTheme {
  id: string;
  name: string;
  design: DocumentDesign;
}

export const THEME_COLOUR_SLOTS: Array<[keyof ThemeColours, string]> = [
  ['text', 'dk1'],
  ['background', 'lt1'],
  ['accent1', 'accent1'],
  ['accent2', 'accent2'],
  ['accent3', 'accent3'],
  ['accent4', 'accent4'],
  ['accent5', 'accent5'],
  ['accent6', 'accent6'],
  ['hyperlink', 'hlink'],
  ['followedHyperlink', 'folHlink'],
];
