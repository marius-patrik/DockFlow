import type { TilingLayoutId, WindowRect } from './window-types';

/**
 * Pure tiling geometry: rects for `count` windows inside `area`, with
 * `gap` px between windows (and half-gap at the edges is the caller's
 * shell-spacing concern — rects here tile the area exactly minus gaps).
 * `mainRatio` (0.2–0.8) sizes the main window in main-stack.
 */
export function computeTilingRects(
  layout: TilingLayoutId,
  count: number,
  area: WindowRect,
  gap = 0,
  mainRatio = 0.55,
): WindowRect[] {
  if (count <= 0) return [];
  const ratio = Math.min(0.8, Math.max(0.2, mainRatio));
  switch (layout) {
    case 'monocle':
      return Array.from({ length: count }, () => ({ ...area }));
    case 'columns':
      return splitEvenly(count, area, gap, 'x');
    case 'rows':
      return splitEvenly(count, area, gap, 'y');
    case 'grid': {
      const cols = Math.ceil(Math.sqrt(count));
      const rows = Math.ceil(count / cols);
      const rects: WindowRect[] = [];
      for (let row = 0; row < rows; row++) {
        const inRow = Math.min(cols, count - row * cols);
        const rowRect = slice(area, gap, 'y', row, rows);
        rects.push(...splitEvenly(inRow, rowRect, gap, 'x'));
      }
      return rects;
    }
    case 'main-stack': {
      if (count === 1) return [{ ...area }];
      const mainWidth = Math.round((area.width - gap) * ratio);
      const main: WindowRect = { ...area, width: mainWidth };
      const stack: WindowRect = {
        x: area.x + mainWidth + gap,
        y: area.y,
        width: area.width - mainWidth - gap,
        height: area.height,
      };
      return [main, ...splitEvenly(count - 1, stack, gap, 'y')];
    }
    case 'spiral': {
      // Dwindle: each window takes half the remaining area, alternating
      // axis; the last window takes what is left.
      const rects: WindowRect[] = [];
      let rest = { ...area };
      for (let index = 0; index < count; index++) {
        if (index === count - 1) {
          rects.push(rest);
          break;
        }
        const axis = index % 2 === 0 ? 'x' : 'y';
        const [first, second] = splitEvenly(2, rest, gap, axis);
        rects.push(first);
        rest = second;
      }
      return rects;
    }
  }
}

function slice(area: WindowRect, gap: number, axis: 'x' | 'y', index: number, total: number) {
  const size = axis === 'x' ? area.width : area.height;
  const each = (size - gap * (total - 1)) / total;
  const offset = index * (each + gap);
  return axis === 'x'
    ? { ...area, x: area.x + offset, width: each }
    : { ...area, y: area.y + offset, height: each };
}

function splitEvenly(count: number, area: WindowRect, gap: number, axis: 'x' | 'y'): WindowRect[] {
  return Array.from({ length: count }, (_, index) => {
    const rect = slice(area, gap, axis, index, count);
    return {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  });
}

/**
 * Split tree Dockview can realise for a layout: slot i>0 splits from
 * slot `from` in `direction`. Mirrors computeTilingRects shapes.
 */
export function tilingSplitTree(
  layout: TilingLayoutId,
  count: number,
): Array<{ from?: number; direction?: 'right' | 'below' }> {
  if (count <= 0) return [];
  const slots: Array<{ from?: number; direction?: 'right' | 'below' }> = [{}];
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
      case 'spiral':
        slots.push({ from: index - 1, direction: (index - 1) % 2 === 0 ? 'right' : 'below' });
        break;
    }
  }
  return slots;
}
