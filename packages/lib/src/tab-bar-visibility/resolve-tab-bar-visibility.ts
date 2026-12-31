/**
 * `appearance.tabBarVisibility`: `auto-hide-empty` (the canonical
 * Dockflow default) hides a group's tab bar while the group has no
 * tabs; `always` keeps every group's tab bar. Applied as
 * `data-tab-bar-visibility` on the document element; CSS lives in
 * index.css. Junk resolves to the canonical default.
 */
export type TabBarVisibility = 'always' | 'auto-hide-empty';

export function resolveTabBarVisibility(value: unknown): TabBarVisibility {
  return value === 'always' ? 'always' : 'auto-hide-empty';
}
