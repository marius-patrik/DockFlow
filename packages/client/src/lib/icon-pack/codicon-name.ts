/**
 * Bundled Codicons UI pack (TODO row 52, approved 2026-12-28):
 * `@vscode/codicons` (CC-BY-4.0) font glyphs for panel/UI icons.
 * Panel icon names are lucide names; this maps each to the nearest
 * codicon glyph. Unknown names fall back to `symbol-misc`, never
 * undefined. The font CSS loads lazily on first codicons render
 * (`load-codicons-css.ts`) so other packs pay no bundle cost.
 */
const CODICON_BY_PANEL_ICON: Record<string, string> = {
  box: 'package',
  'circle-alert': 'warning',
  'circuit-board': 'circuit-board',
  clapperboard: 'play-circle',
  compass: 'browser',
  database: 'database',
  'file-pen-line': 'edit',
  'file-text': 'file',
  'folder-git': 'repo',
  'folder-tree': 'files',
  'git-branch': 'source-control',
  github: 'github',
  image: 'file-media',
  key: 'key',
  'layout-dashboard': 'layout',
  'message-square': 'comment',
  music: 'music',
  'pen-tool': 'pencil',
  presentation: 'preview',
  settings: 'settings-gear',
  table: 'table',
  terminal: 'terminal',
  workflow: 'git-merge',
};

export function codiconName(panelIconName: string): string {
  return CODICON_BY_PANEL_ICON[panelIconName] ?? 'symbol-misc';
}
