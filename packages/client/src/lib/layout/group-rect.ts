import type { WindowRect } from '@/lib/window-manager/window-types';
import type { DockGroup } from './core';
import { mainCardRect } from './windows-main-card-rect';

export function groupRect(group: DockGroup): WindowRect | null {
  const box = group.api.boundingBox;
  if (!box) return null;
  const card = mainCardRect();
  return { x: card.x + box.left, y: card.y + box.top, width: box.width, height: box.height };
}
