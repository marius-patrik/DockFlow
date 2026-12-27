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

export function toggleReadonlyPath(
  paths: readonly string[],
  path: string,
  dirty: boolean,
): ReadonlyToggleResult {
  if (paths.includes(path)) {
    return { paths: paths.filter((entry) => entry !== path), changed: true, refusal: null };
  }
  if (dirty) return { paths: [...paths], changed: false, refusal: 'dirty' };
  return { paths: [...paths, path], changed: true, refusal: null };
}

export function isReadonlyPath(paths: readonly string[], path: string | null): boolean {
  return path !== null && paths.includes(path);
}
