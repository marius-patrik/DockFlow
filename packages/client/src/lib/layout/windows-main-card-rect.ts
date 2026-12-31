import type { WindowRect } from '@/lib/window-manager/window-types';

export function mainCardRect(): WindowRect {
  const card = document.querySelector('.dockflow-main-card')?.getBoundingClientRect();
  return card
    ? { x: card.left, y: card.top, width: card.width, height: card.height }
    : { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
}
