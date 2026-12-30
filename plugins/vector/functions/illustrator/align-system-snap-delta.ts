import type { Rect } from './align-system';

export const snapDelta = (rect: Rect, dx: number, dy: number, pixelGrid?: boolean) =>
  pixelGrid
    ? { dx: Math.round(rect.x + dx) - rect.x, dy: Math.round(rect.y + dy) - rect.y }
    : { dx, dy };
