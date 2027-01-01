/**
 * `workbench.secondarySideBarDefaultVisibility` resolved with the
 * stock fallback (.agents/requirements/vscode-workbench-behaviour.md).
 * Junk/missing values resolve to `hidden`.
 */
export type SecondarySidebarDefaultVisibility = 'hidden' | 'visible';

export function resolveSecondarySidebarDefaultVisibility(
  value: unknown,
): SecondarySidebarDefaultVisibility {
  return value === 'visible' ? 'visible' : 'hidden';
}
