/**
 * Undo/redo history for theme-variable edits (UX §15): snapshots of
 * the overrides record, capped, with consecutive identical snapshots
 * collapsed (colour-picker drags emit many). Pure and generic over
 * the snapshot shape so the editor owns persistence.
 */
export interface ThemeEditHistory<T> {
  past: T[];
  future: T[];
}

export const THEME_HISTORY_LIMIT = 50;
export { emptyThemeEditHistory } from './empty-theme-edit-history';
export { recordThemeEdit } from './record-theme-edit';
export { redoThemeEdit } from './redo-theme-edit';
export { undoThemeEdit } from './undo-theme-edit';
