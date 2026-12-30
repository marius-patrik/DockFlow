export interface EditorSymbol {
  name: string;
  kind: string;
  line: number;
  /** Heading depth for markdown headings (1-6); 0 for code symbols. */
  depth: number;
}

/**
 * Ask the editor showing `path` to reveal `line`. The request is parked
 * as pending (consumed by the editor when it mounts, e.g. right after
 * openFile creates its panel) and also broadcast for an already-mounted
 * editor. Used by the sidebar Outline/Search views.
 */
export const REVEAL_LINE_EVENT = 'dockflow:reveal-line';

export interface RevealLineRequest {
  path: string;
  line: number;
  /** Search match to select + decorate on the revealed line (§10). */
  match?: {
    query: string;
    options: import('@dockflow/plugin-explorer/functions/workspace-search/search-options').WorkspaceSearchOptions;
  };
}

export const pendingRevealHolder: { current: RevealLineRequest | null } = { current: null };
