/**
 * Explorer type-ahead match (.agents/requirements/vscode-workbench-behaviour.md):
 * index of the first candidate whose name starts with the typed
 * buffer, case- and diacritics-insensitive, or -1. An empty buffer
 * never matches.
 */
function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function keyboardNavMatch(buffer: string, names: readonly string[]): number {
  const needle = fold(buffer.trim());
  if (!needle) return -1;
  return names.findIndex((name) => fold(name).startsWith(needle));
}
