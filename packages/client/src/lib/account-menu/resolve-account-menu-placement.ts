/**
 * Account menu placement: the menu opens away from the window edge
 * its trigger sits on — a right sidebar/rail opens left, a bottom
 * bar opens up — so it is fully visible instead of clipped by the
 * viewport edge. The dropdown primitive's collision handling
 * (flip + shift within the viewport) is the safety net; this
 * resolver picks the correct preferred side from layout data, for
 * every profile and placement the shell element can be moved to.
 */
export interface AccountMenuPlacement {
  side: 'top' | 'bottom' | 'left' | 'right';
  align: 'start' | 'end';
}

export function resolveAccountMenuPlacement(input: {
  variant: 'sidebar' | 'bar' | 'activity';
  /** Shell region the account element is placed in, when known. */
  region?: string | undefined;
  /** Edge the activity rail/dock sits on, for the activity variant. */
  railSide?: string | undefined;
  /** appearance.sidebarPosition value. */
  sidebarPosition?: unknown;
  isMobile?: boolean;
}): AccountMenuPlacement {
  if (input.variant === 'activity') {
    if (input.railSide === 'right') return { side: 'left', align: 'end' };
    if (input.railSide === 'top') return { side: 'bottom', align: 'end' };
    if (input.railSide === 'bottom') return { side: 'top', align: 'end' };
    return { side: 'right', align: 'end' };
  }
  if (input.variant === 'bar' && input.region !== 'sidebar') {
    return input.region === 'statusbar'
      ? { side: 'top', align: 'end' }
      : { side: 'bottom', align: 'end' };
  }
  if (input.isMobile) return { side: 'bottom', align: 'end' };
  return input.sidebarPosition === 'left'
    ? { side: 'right', align: 'end' }
    : { side: 'left', align: 'end' };
}
