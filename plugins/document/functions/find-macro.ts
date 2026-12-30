import type { DocumentMacro, MacroLibrary, MacroStore } from './macros';

export function findMacro(library: MacroLibrary, name: string): DocumentMacro | null {
  for (const store of ['document', 'template', 'global'] as MacroStore[]) {
    const macro = library[store].find((entry) => entry.name === name);
    if (macro) return macro;
  }
  return null;
}
