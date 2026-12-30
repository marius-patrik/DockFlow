import { deleteMacro } from './delete-macro';
import { findMacro } from './find-macro';
import type { MacroLibrary, MacroStore } from './macros';
import { upsertMacro } from './upsert-macro';

/** Organizer copy/move between document, template and global stores. */
export function organizerTransfer(
  library: MacroLibrary,
  name: string,
  to: MacroStore,
  move: boolean,
): MacroLibrary {
  const macro = findMacro(library, name);
  if (!macro) return library;
  const base = move ? deleteMacro(library, name) : library;
  return upsertMacro(base, { ...macro, store: to });
}
