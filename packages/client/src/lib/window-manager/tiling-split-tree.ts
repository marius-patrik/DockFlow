import type { TilingLayoutId, WindowRect } from './window-types';

/**
 * Split tree Dockview can realise for a layout: slot i>0 splits from
 * slot `from` in `direction`. Mirrors computeTilingRects shapes.
 */
export function tilingSplitTree(
  layout: TilingLayoutId,
  count: number,
  area?: WindowRect,
): Array<{ from?: number; direction?: 'left' | 'right' | 'above' | 'below' }> {
  if (count <= 0) return [];
  const slots: Array<{ from?: number; direction?: 'left' | 'right' | 'above' | 'below' }> = [{}];
  if (layout === 'monocle') return slots;
  for (let index = 1; index < count; index++) {
    switch (layout) {
      case 'columns':
        slots.push({ from: index - 1, direction: 'right' });
        break;
      case 'rows':
        slots.push({ from: index - 1, direction: 'below' });
        break;
      case 'grid': {
        const cols = Math.ceil(Math.sqrt(count));
        slots.push(
          index % cols === 0
            ? { from: index - cols, direction: 'below' }
            : { from: index - 1, direction: 'right' },
        );
        break;
      }
      case 'main-stack':
        slots.push(
          index === 1 ? { from: 0, direction: 'right' } : { from: index - 1, direction: 'below' },
        );
        break;
      case 'main-bottom':
        slots.push(
          index === 1 ? { from: 0, direction: 'below' } : { from: index - 1, direction: 'right' },
        );
        break;
      case 'center-main':
        // 1 splits left of main, 2 right of main, later windows stack
        // below their side's previous window.
        slots.push(
          index === 1
            ? { from: 0, direction: 'left' }
            : index === 2
              ? { from: 0, direction: 'right' }
              : { from: index - 2, direction: 'below' },
        );
        break;
      case 'bsp': {
        const parent = bspParent(count, index, !area || area.width >= area.height);
        slots.push({ from: parent.from, direction: parent.direction });
        break;
      }
      case 'spiral':
        slots.push({ from: index - 1, direction: (index - 1) % 2 === 0 ? 'right' : 'below' });
        break;
    }
  }
  return slots;
}

/**
 * For BSP slot `index`, the earlier slot it splits from and the
 * direction: the first window of each right/bottom half splits from
 * the first window of its left/top half. Axis starts on the area's
 * longer side and alternates by depth, exactly as bspRects splits.
 */
function bspParent(
  count: number,
  index: number,
  rootWide: boolean,
): { from: number; direction: 'right' | 'below' } {
  let start = 0;
  let size = count;
  let depth = 0;
  for (;;) {
    const firstCount = Math.ceil(size / 2);
    if (index === start + firstCount) {
      const wide = depth % 2 === 0 ? rootWide : !rootWide;
      return { from: start, direction: wide ? 'right' : 'below' };
    }
    if (index < start + firstCount) {
      size = firstCount;
    } else {
      start += firstCount;
      size -= firstCount;
    }
    depth++;
  }
}
