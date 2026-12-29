/**
 * `appearance.tabBarVisibility`: `always` keeps every group's tab bar
 * (the Dockflow default, so an empty group still offers its "+"
 * picker); `auto-hide-empty` hides a group's tab bar while the group
 * has no tabs, the Windows/macOS convention their profiles ship as
 * data. Applied as `data-tab-bar-visibility` on the document element;
 * CSS lives in index.css. Junk resolves to `always`.
 */
export type TabBarVisibility = 'always' | 'auto-hide-empty';

export function resolveTabBarVisibility(value: unknown): TabBarVisibility {
  return value === 'auto-hide-empty' ? 'auto-hide-empty' : 'always';
}
