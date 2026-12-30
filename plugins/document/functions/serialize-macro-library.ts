import type { MacroLibrary } from './macros';

export function serializeMacroLibrary(library: MacroLibrary): string {
  return JSON.stringify(library);
}
