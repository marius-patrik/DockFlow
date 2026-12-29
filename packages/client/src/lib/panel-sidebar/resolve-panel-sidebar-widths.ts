/**
 * Effective panel-sidebar widths (STYLING-ENGINE §V): a profile/theme
 * may pin `--panel-sidebar-default-width` / `-min-width` / `-max-width`
 * so every panel's own sidebar opens at one consistent width. The
 * stock value of each var is 0, the "unset" sentinel: a zero (or junk)
 * var leaves the panel's own prop default/bounds in charge, a positive
 * var wins over the prop. A width the user dragged and persisted still
 * wins over both — that precedence lives in PanelSidebar, which only
 * asks here for the default and the clamp bounds.
 */
export interface PanelSidebarWidthProps {
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
}

export interface PanelSidebarWidthVars {
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
}

function positive(value: number): number | null {
  return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
}

export function resolvePanelSidebarWidths(
  props: PanelSidebarWidthProps,
  vars: PanelSidebarWidthVars,
): PanelSidebarWidthProps {
  const minWidth = positive(vars.minWidth) ?? props.minWidth;
  const maxWidth = Math.max(minWidth, positive(vars.maxWidth) ?? props.maxWidth);
  const defaultWidth = Math.min(
    maxWidth,
    Math.max(minWidth, positive(vars.defaultWidth) ?? props.defaultWidth),
  );
  return { defaultWidth, minWidth, maxWidth };
}
