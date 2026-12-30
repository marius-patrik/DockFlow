import { SHELL_REGION_CONTAINER_IDS, shellSurfaceTokens } from './shell-surface-tokens';
import type { LayoutDocument } from './types';

/**
 * Why a tree cannot render as the shell, or null when it can:
 * exactly one window area and each region container at most once.
 * Anything else falls back to the derived whole-shell tree, so a
 * malformed edit can never compose a blank or doubled shell.
 */
export function shellTreeProblem(document: LayoutDocument): string | null {
  const tokens = shellSurfaceTokens(document.root);
  const windows = tokens.filter((token) => token.startsWith('window@')).length;
  if (windows !== 1) return `tree has ${windows} window areas`;
  for (const region of SHELL_REGION_CONTAINER_IDS) {
    const count = tokens.filter((token) => token.startsWith(`${region}@`)).length;
    if (count > 1) return `tree has ${count} ${region} regions`;
  }
  return null;
}
