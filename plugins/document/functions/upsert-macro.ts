import type { DocumentMacro, MacroLibrary } from './macros';

export function upsertMacro(library: MacroLibrary, macro: DocumentMacro): MacroLibrary {
  const next: MacroLibrary = {
    document: [...library.document],
    template: [...library.template],
    global: [...library.global],
  };
  const list = next[macro.store];
  const index = list.findIndex((entry) => entry.name === macro.name);
  if (index >= 0) list[index] = macro;
  else list.push(macro);
  return next;
}
