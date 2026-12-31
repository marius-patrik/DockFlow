import type { MacroLibrary } from './macros';

export function emptyMacroLibrary(): MacroLibrary {
  return { document: [], template: [], global: [] };
}
