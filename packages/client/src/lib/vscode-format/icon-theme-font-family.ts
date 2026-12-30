/** CSS font-family name for an imported VS Code icon-theme font (PLAN 29). */
export function iconThemeFontFamily(fontId: string): string {
  const slug = fontId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `dockflow-vscode-${slug || 'icon-font'}`;
}
