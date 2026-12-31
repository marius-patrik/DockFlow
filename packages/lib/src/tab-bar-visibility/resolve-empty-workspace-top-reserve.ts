import { resolveTabBarVisibility } from './resolve-tab-bar-visibility';

/**
 * Whether the empty workspace (welcome/launchpad) reserves tab-bar
 * height at its top edge. The reserve exists only while a tab bar
 * actually paints there: `auto-hide-empty` hides the empty group's
 * bar (Windows/macOS profile data), and a bottom/left/right tab bar
 * never occupies the top edge. Reserving anyway left a phantom
 * header gap above the welcome content.
 */
export function emptyWorkspaceReservesTabBarTop(input: {
  tabBarVisibility: unknown;
  tabBarPosition: unknown;
}): boolean {
  if (resolveTabBarVisibility(input.tabBarVisibility) === 'auto-hide-empty') return false;
  return (
    input.tabBarPosition !== 'bottom' &&
    input.tabBarPosition !== 'left' &&
    input.tabBarPosition !== 'right'
  );
}
