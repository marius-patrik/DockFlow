/**
 * `workbench.panelAlignment` resolved with the stock fallback
 * (docs/plans/vscode-panel-preferred-themes.md): `justify` spans the
 * full main-card width, `center`/`left`/`right` inset the secondary
 * panel to 75% aligned accordingly (bottom/top positions only).
 * Junk/missing values resolve to `justify`.
 */
export type PanelAlignment = 'justify' | 'center' | 'left' | 'right';

export function resolvePanelAlignment(value: unknown): PanelAlignment {
  return value === 'center' || value === 'left' || value === 'right' ? value : 'justify';
}
