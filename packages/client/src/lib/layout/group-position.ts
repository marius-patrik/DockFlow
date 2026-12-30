import type { SecondaryPanelLocation } from '@/store/app-store';
import type { DockGroup } from './core';

export function groupPosition(group: DockGroup): SecondaryPanelLocation | null {
  const location = group.api.location;
  return location.type === 'edge' ? location.position : null;
}
