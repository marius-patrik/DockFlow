import type { PrintPlacement } from './prepress-types';

/** 9-point placement origin for scaled artwork inside the media (§21). */
export function placementOrigin(
  media: { width: number; height: number },
  artwork: { width: number; height: number },
  placement: PrintPlacement,
  offsetX = 0,
  offsetY = 0,
): { x: number; y: number } {
  const [vertical, horizontal] =
    placement === 'center' ? ['middle', 'center'] : placement.split('-');
  const x =
    horizontal === 'left'
      ? 0
      : horizontal === 'right'
        ? media.width - artwork.width
        : (media.width - artwork.width) / 2;
  const y =
    vertical === 'bottom'
      ? 0
      : vertical === 'top'
        ? media.height - artwork.height
        : (media.height - artwork.height) / 2;
  return { x: x + offsetX, y: y + offsetY };
}
