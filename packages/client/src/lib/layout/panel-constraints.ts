/**
 * Panel minimum size (#1842): a docked panel must never collapse to a
 * narrow strip where text fragments per line and buttons clip. The
 * one place that decides the Dockview constraints for a panel, from
 * the adjustable theme tokens `--panel-min-width` /
 * `--panel-min-height` (theme registry, Shell group; 0 = opt out).
 *
 * Edge groups (secondary panel/sidebar) keep their own axis rule:
 * the axis the sash resizes is bounded by
 * `--secondary-panel-min-size` (edge-areas `edgeMinSize`), the other
 * axis is the full shell extent and stays unconstrained here, so a
 * bottom panel can still be 96px tall and a side area 96px wide when
 * the user sets it that way. Grid/floating/popout panels get both
 * panel minima.
 */

export interface PanelMinTokens {
  /** `--panel-min-width`, px. */
  minWidth: number;
  /** `--panel-min-height`, px. */
  minHeight: number;
  /** `--secondary-panel-min-size`, px (edge axis). */
  edgeMinSize: number;
}

export type PanelLocation =
  | { type: 'grid' | 'floating' | 'popout' }
  | { type: 'edge'; position: 'left' | 'right' | 'top' | 'bottom' };

export interface PanelConstraints {
  minimumWidth: number;
  minimumHeight: number;
}

export const PANEL_MIN_WIDTH_DEFAULT = 240;
export const PANEL_MIN_HEIGHT_DEFAULT = 160;

export function panelConstraints(
  location: PanelLocation,
  tokens: PanelMinTokens,
): PanelConstraints {
  if (location.type === 'edge') {
    return location.position === 'left' || location.position === 'right'
      ? { minimumWidth: tokens.edgeMinSize, minimumHeight: 0 }
      : { minimumWidth: 0, minimumHeight: tokens.edgeMinSize };
  }
  return { minimumWidth: tokens.minWidth, minimumHeight: tokens.minHeight };
}
