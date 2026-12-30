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

export function requestLineReveal(
  path: string,
  line: number,
  match?: RevealLineRequest['match'],
): void {
  pendingRevealHolder.current = { path, line, ...(match ? { match } : {}) };
  window.dispatchEvent(
    new CustomEvent<RevealLineRequest>(REVEAL_LINE_EVENT, { detail: pendingRevealHolder.current }),
  );
}

export function scanSymbols(content: string): EditorSymbol[] {
  const symbols: EditorSymbol[] = [];
  const patterns: Array<[RegExp, string]> = [
    [/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/, 'function'],
    [/^\s*(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/, 'class'],
    [/^\s*(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)/, 'interface'],
    [/^\s*(?:export\s+)?type\s+([A-Za-z_$][\w$]*)\s*[=<]/, 'type'],
    [/^\s*(?:export\s+)?enum\s+([A-Za-z_$][\w$]*)/, 'enum'],
    [/^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*[:=]/, 'const'],
    [/^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/, 'function'],
    [/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+([A-Za-z_]\w*)/, 'function'],
    [/^\s*(?:pub(?:\([^)]*\))?\s+)?struct\s+([A-Za-z_]\w*)/, 'struct'],
    [/^\s*(?:pub(?:\([^)]*\))?\s+)?trait\s+([A-Za-z_]\w*)/, 'trait'],
    [/^\s*impl(?:<[^>]*>)?\s+(?:[\w:]+\s+for\s+)?([A-Za-z_]\w*)/, 'impl'],
    [/^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/, 'function'],
    [/^\s*(?:function\s+)?([A-Za-z_]\w*)\s*\(\s*\)\s*\{/, 'function'],
    [/^(#{1,6})\s+(.+?)\s*#*$/, 'heading'],
  ];
  const lines = content.split('\n', 5000);
  lines.forEach((text, index) => {
    for (const [pattern, kind] of patterns) {
      const match = pattern.exec(text);
      if (match) {
        if (kind === 'heading') {
          symbols.push({
            name: match[2] ?? '',
            kind,
            line: index + 1,
            depth: (match[1] ?? '').length,
          });
        } else {
          symbols.push({ name: match[1] ?? '', kind, line: index + 1, depth: 0 });
        }
        break;
      }
    }
  });
  return symbols;
}
export { consumePendingReveal } from '../../../packages/client/src/lib/consume-pending-reveal';
