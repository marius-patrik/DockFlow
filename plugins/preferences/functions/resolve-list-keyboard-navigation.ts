/**
 * `workbench.listKeyboardNavigation` resolved with the stock fallback
 * (.agents/requirements/vscode-workbench-behaviour.md): Explorer type-ahead
 * jumps (`simple`), jumps and marks (`highlight`), or filters
 * (`filter`). Junk/missing values resolve to `highlight`.
 */
export type ListKeyboardNavigation = 'simple' | 'highlight' | 'filter';

export function resolveListKeyboardNavigation(value: unknown): ListKeyboardNavigation {
  return value === 'simple' || value === 'filter' ? value : 'highlight';
}
