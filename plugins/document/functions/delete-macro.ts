import type { MacroLibrary } from './macros';

export function deleteMacro(library: MacroLibrary, name: string): MacroLibrary {
  return {
    document: library.document.filter((entry) => entry.name !== name),
    template: library.template.filter((entry) => entry.name !== name),
    global: library.global.filter((entry) => entry.name !== name),
  };
}
