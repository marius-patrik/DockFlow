import { parseLayoutDocument } from './parse-layout-document';
import { shellSurfaceTokens } from './shell-surface-tokens';
import { shellTreeProblem } from './shell-tree-problem';
import type { LayoutDocument } from './types';

/**
 * Which tree renders the shell (PLAN 27, migration slice 3).
 *
 * The resolved profile tree (`general.declarativeLayout`, written by
 * the theme stack / layout editor) is the shell structure. Three
 * modes, user-configurable via `general.declarativeShellRenderer`:
 *
 * - `auto` (default): the stored tree renders when its surface plan
 *   matches the tree derived from the live placement settings, so a
 *   profile renders exactly as its tree declares while placement
 *   settings (sidebar side, bar placement, pinned placement, …)
 *   stay live — change one and the derived tree renders instead.
 * - `tree`: the stored tree wins outright (the layout editor sets
 *   this on edit, so tree edits are what you see); placement
 *   settings are seeds again only in `auto`.
 * - `legacy`: the pre-tree hardcoded shell arrangement.
 *
 * Fallback is total: an absent/malformed stored tree, a tree with
 * no (or two) window areas, or duplicated region containers all
 * fall back to the derived whole-shell tree — the app can never
 * compose itself into a blank screen.
 * Contract: .agents/requirements/declarative-layout.md
 */
export type DeclarativeShellMode = 'auto' | 'tree' | 'legacy';

export interface DeclarativeShellResolution {
  source: 'stored-tree' | 'derived-tree' | 'legacy';
  /** Null only in legacy mode. */
  document: LayoutDocument | null;
  reason: string;
}

export function resolveDeclarativeShell(input: {
  mode: unknown;
  stored: unknown;
  derived: LayoutDocument;
  /** Active generic bar container ids (#1897) for the parity check. */
  barContainerIds?: readonly string[] | undefined;
}): DeclarativeShellResolution {
  if (input.mode === 'legacy') {
    return { source: 'legacy', document: null, reason: 'renderer set to legacy' };
  }
  let stored: LayoutDocument | null = null;
  let problem: string | null = null;
  if (input.stored !== undefined && input.stored !== null) {
    try {
      stored = parseLayoutDocument(input.stored);
      problem = shellTreeProblem(stored);
      if (problem) stored = null;
    } catch (error) {
      problem = error instanceof Error ? error.message : 'unparseable tree';
    }
  }
  if (!stored) {
    return {
      source: 'derived-tree',
      document: input.derived,
      reason: problem
        ? `stored tree unusable (${problem}); derived tree renders`
        : 'no stored tree; derived tree renders',
    };
  }
  if (input.mode === 'tree') {
    return { source: 'stored-tree', document: stored, reason: 'renderer set to tree' };
  }
  const storedTokens = shellSurfaceTokens(stored.root, input.barContainerIds);
  const derivedTokens = shellSurfaceTokens(input.derived.root, input.barContainerIds);
  if (storedTokens.join('\n') === derivedTokens.join('\n')) {
    return {
      source: 'stored-tree',
      document: stored,
      reason: 'stored tree matches live placement',
    };
  }
  return {
    source: 'derived-tree',
    document: input.derived,
    reason: 'placement settings diverged from stored tree; derived tree renders',
  };
}
