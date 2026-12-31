/**
 * Panel icon id for a tab/picker row: dynamic panel ids
 * (terminal:<n>, browser:<id>, document:<path>, pdf:<path>, editor)
 * map to their panel's icon; every other id is its own icon id.
 * Shared by DockviewTab and the tab-list menu so both render the
 * same single glyph for the same tab.
 */
export function panelIconId(panelId: string): string {
  if (panelId.startsWith('terminal:')) return 'terminal';
  if (panelId.startsWith('browser:')) return 'browser';
  if (
    panelId.startsWith('document:') ||
    panelId.startsWith('pdf:') ||
    panelId === 'editor' ||
    panelId === 'pdf'
  ) {
    return 'document';
  }
  return panelId;
}
