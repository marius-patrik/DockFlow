import { deleteMacro } from './delete-macro';
import { findMacro } from './find-macro';
import type { MacroLibrary } from './macros';
import { upsertMacro } from './upsert-macro';
import { validateMacroName } from './validate-macro-name';

export function renameMacro(library: MacroLibrary, name: string, nextName: string): MacroLibrary {
  const error = validateMacroName(nextName);
  if (error) throw new Error(error);
  const macro = findMacro(library, name);
  if (!macro) return library;
  return upsertMacro(deleteMacro(library, name), { ...macro, name: nextName });
}
