import type { ShellRegionId } from '@/lib/shell-layout';

export interface StatusElementProps {
  region: ShellRegionId;
}
export { GitStatusElement } from './git-status-element';
export { NotificationsStatusElement } from './notifications-status-element';
export { PanelStatusElement } from './panel-status-element';
export { ProblemsStatusElement } from './problems-status-element';
