import type { WindowRect } from '@/lib/window-manager/window-types';

export function viewportRect(): WindowRect {
  return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
}
