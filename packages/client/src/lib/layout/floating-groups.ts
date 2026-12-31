import type { DockGroup } from './core';
import { api } from './set-api';

export function floatingGroups(): DockGroup[] {
  return (api?.groups ?? []).filter(
    (group) => group.api.location.type === 'floating' && group.panels.length > 0,
  );
}
