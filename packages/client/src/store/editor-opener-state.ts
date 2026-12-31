/**
 * The layout module registers how to open/focus the editor panel here, so the
 * store does not need to import the layout module (which imports the store).
 * Own module: importing it never cycles back through app-store.
 */
export const editorOpenerState: {
  current: ((path: string, options?: { permanent?: boolean }) => void) | null;
} = { current: null };
