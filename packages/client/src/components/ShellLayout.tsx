export { removeShellElementInstance } from '@/lib/remove-shell-element-instance';

export const REGION_PREFIX = 'region:';

/** Elements hidden when the sidebar is icon-collapsed (pinned + account stay). */
export const COLLAPSED_VISIBLE = new Set([
  'pinned-list',
  // Lower section collapses to its view icon (SidebarSection), not vanish.
  'file-tree',
  'account-menu',
  'sidebar-toggle',
  'omnibar',
  'edit-layout-button',
  'layout-controls',
]);
export { ShellLayoutProvider } from './shell-layout-provider';
export { ShellRegion } from './shell-region';
