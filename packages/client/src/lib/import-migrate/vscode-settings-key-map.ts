/**
 * VS Code `settings.json` key mapping, one table both directions
 * (contract .agents/requirements/vscode-format-extended.md §3):
 * VS Code keys keep their names where Dockflow uses the same key;
 * where the names differ the row below is the bijection; every
 * other Dockflow-only key exports under `dockflow.*` and imports
 * back by stripping the prefix. Losslessness beats cleverness —
 * a key only renames when the mapping is exact both ways.
 */

/** VS Code key → Dockflow key where the names differ. */
export const VSCODE_TO_DOCKFLOW_KEYS: Record<string, string> = {
  'editor.minimap.enabled': 'editor.minimap',
  'editor.stickyScroll.enabled': 'editor.stickyScroll',
  'editor.bracketPairColorization.enabled': 'editor.bracketPairColorization',
  'editor.guides.indentation': 'editor.guidesIndentation',
  'editor.guides.bracketPairs': 'editor.guidesBracketPairs',
  'editor.inlineSuggest.enabled': 'editor.inlineSuggestEnabled',
  'editor.unicodeHighlight.ambiguousCharacters': 'editor.unicodeHighlightAmbiguous',
  'editor.unicodeHighlight.invisibleCharacters': 'editor.unicodeHighlightInvisible',
  'terminal.integrated.fontSize': 'terminal.fontSize',
  'terminal.integrated.cursorStyle': 'terminal.cursorStyle',
  'terminal.integrated.cursorBlinking': 'terminal.cursorBlink',
  'terminal.integrated.scrollback': 'terminal.scrollback',
  'workbench.tree.indent': 'workbench.treeIndent',
  'workbench.tree.renderIndentGuides': 'workbench.treeRenderIndentGuides',
  'workbench.tree.expandMode': 'workbench.treeExpandMode',
  'workbench.list.horizontalScrolling': 'workbench.listHorizontalScrolling',
  'workbench.list.keyboardNavigation': 'workbench.listKeyboardNavigation',
};

/** Dockflow key → VS Code key (exact inverse of the table above). */
export const DOCKFLOW_TO_VSCODE_KEYS: Record<string, string> = Object.fromEntries(
  Object.entries(VSCODE_TO_DOCKFLOW_KEYS).map(([vscode, dockflow]) => [dockflow, vscode]),
);

/**
 * Key prefixes Dockflow shares verbatim with VS Code: a Dockflow
 * key under one of these is already the VS Code key and exports
 * unchanged. Everything else is Dockflow-only (`dockflow.*`).
 */
export const VSCODE_SHARED_PREFIXES = [
  'editor.',
  'workbench.',
  'window.',
  'files.',
  'terminal.integrated.',
  'git.',
  'search.',
  'breadcrumbs.',
  'explorer.',
  'debug.',
] as const;

/** The `settings.json` key a Dockflow setting exports as. */
export function vscodeKeyForDockflowKey(dockflowKey: string): string {
  const renamed = DOCKFLOW_TO_VSCODE_KEYS[dockflowKey];
  if (renamed) return renamed;
  if (VSCODE_SHARED_PREFIXES.some((prefix) => dockflowKey.startsWith(prefix))) {
    return dockflowKey;
  }
  return `dockflow.${dockflowKey}`;
}
