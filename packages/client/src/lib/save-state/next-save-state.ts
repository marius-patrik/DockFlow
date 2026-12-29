/**
 * Per-surface saved state (UX §12): every autosaving surface shows
 * saved / saving / unsaved / error on itself, not only in the
 * statusbar. One transition table so Document, Diagram and Settings
 * can never disagree about what an edit, a save start, a success or
 * a failure does to the indicator. A failure keeps the surface
 * visibly unsaved (error), never silently back to saved.
 */
export type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';
export type SaveEvent = 'edit' | 'save-start' | 'save-success' | 'save-failure' | 'load';

export function nextSaveState(current: SaveState, event: SaveEvent): SaveState {
  switch (event) {
    case 'edit':
      void current;
      return 'unsaved';
    case 'save-start':
      return 'saving';
    case 'save-success':
      return 'saved';
    case 'save-failure':
      return 'error';
    case 'load':
      return 'saved';
  }
}
