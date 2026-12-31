import { api } from './set-api';
import type { TabBarPosition } from './sync';

/** Move every grid group's tab bar to one edge (appearance.tabBarPosition;
 *  edge groups keep their own header). */
export function applyTabBarPosition(position: TabBarPosition) {
  if (!api) return;
  for (const group of api.groups) {
    if (group.api.location.type !== 'grid') continue;
    group.api.setHeaderPosition(position);
  }
}
