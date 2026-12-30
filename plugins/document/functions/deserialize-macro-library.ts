import { createMacro } from './create-macro';
import { emptyMacroLibrary } from './empty-macro-library';
import type { MacroLibrary, MacroStore } from './macros';
import { validateMacroName } from './validate-macro-name';

export function deserializeMacroLibrary(raw: string): MacroLibrary {
  try {
    const parsed = JSON.parse(raw) as Partial<MacroLibrary>;
    const library = emptyMacroLibrary();
    for (const store of ['document', 'template', 'global'] as MacroStore[]) {
      const entries = Array.isArray(parsed[store]) ? parsed[store] : [];
      library[store] = entries
        .filter((entry) => entry && validateMacroName(String(entry.name)) === null)
        .map((entry) => createMacro({ ...entry, store }));
    }
    return library;
  } catch {
    return emptyMacroLibrary();
  }
}
