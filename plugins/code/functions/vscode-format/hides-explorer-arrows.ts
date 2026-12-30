import { parseVsCodeIconThemeDocuments } from '@dockflow/plugin-code/functions/vscode-format/icon-theme-document';

/**
 * VS Code file icon theme `hidesExplorerArrows` (PLAN 29): when the
 * active imported file theme sets it, the explorer tree renders no
 * disclosure chevrons (rows still expand on click / double-click per
 * `explorer.expandMode`, and `aria-expanded` still reports state).
 * Pure over the persisted `appearance.vscodeIconThemeDocuments` value.
 */
export function hidesExplorerArrows(documents: unknown): boolean {
  return parseVsCodeIconThemeDocuments(documents).file?.hidesExplorerArrows === true;
}
