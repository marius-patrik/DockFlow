import type { SecondaryPanelLocation } from '@/store/app-store';
import type { DockGroup } from './core';

export function groupSize(group: DockGroup, position: SecondaryPanelLocation): number {
  const box = group.api.boundingBox;
  if (!box) return 0;
  return position === 'bottom' || position === 'top' ? box.height : box.width;
}
