/**
 * Readonly editor tabs (VS Code parity slice 8 remainder), as general
 * customisation — every editor file can be toggled readonly for the
 * session (tab context menu, `editor.toggle-readonly` command, toolbar).
 * The set of readonly paths lives in the app store (persisted locally);
 * Monaco receives `readOnly`, Save/undo/redo disable, and the tab shows
 * a lock glyph. A dirty file refuses to become readonly — unsaved edits
 * must be saved or discarded first, so readonly never strands changes
 * that can no longer be written. Making a file writable again always
 * succeeds.
 */
export interface ReadonlyToggleResult {
  paths: string[];
  /** True when the set changed. */
  changed: boolean;
  /** Why the toggle was refused, when it was. */
  refusal: 'dirty' | null;
}
