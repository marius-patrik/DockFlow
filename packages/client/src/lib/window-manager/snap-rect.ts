import type { SnapZone, WindowRect } from './window-types';

/** Rect a floating window takes when snapped to `zone` of `area`. */
export function snapRect(zone: SnapZone, area: WindowRect, gap = 0): WindowRect {
  const halfW = Math.floor((area.width - gap) / 2);
  const halfH = Math.floor((area.height - gap) / 2);
  const rightX = area.x + area.width - halfW;
  const bottomY = area.y + area.height - halfH;
  switch (zone) {
    case 'full':
      return { ...area };
    case 'left-half':
      return { x: area.x, y: area.y, width: halfW, height: area.height };
    case 'right-half':
      return { x: rightX, y: area.y, width: halfW, height: area.height };
    case 'top-half':
      return { x: area.x, y: area.y, width: area.width, height: halfH };
    case 'bottom-half':
      return { x: area.x, y: bottomY, width: area.width, height: halfH };
    case 'top-left':
      return { x: area.x, y: area.y, width: halfW, height: halfH };
    case 'top-right':
      return { x: rightX, y: area.y, width: halfW, height: halfH };
    case 'bottom-left':
      return { x: area.x, y: bottomY, width: halfW, height: halfH };
    case 'bottom-right':
      return { x: rightX, y: bottomY, width: halfW, height: halfH };
  }
}
