import type { TilingLayoutId, WindowRect } from './window-types';

/**
 * Pure tiling geometry: rects for `count` windows inside `area`, with
 * `gap` px between windows (and half-gap at the edges is the caller's
 * shell-spacing concern — rects here tile the area exactly minus gaps).
 * `mainRatio` (0.2–0.8) sizes the main window in the main-* and
 * centre-main layouts.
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
      const rowRects = splitEvenly(rows, area, gap, 'y');
      for (let row = 0; row < rows; row++) {
        const inRow = Math.min(cols, count - row * cols);
        const rowRect = rowRects[row];
        if (rowRect) rects.push(...splitEvenly(inRow, rowRect, gap, 'x'));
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
    case 'main-bottom': {
      if (count === 1) return [{ ...area }];
      const mainHeight = Math.round((area.height - gap) * ratio);
      const main: WindowRect = { ...area, height: mainHeight };
      const stack: WindowRect = {
        x: area.x,
        y: area.y + mainHeight + gap,
        width: area.width,
        height: area.height - mainHeight - gap,
      };
      return [main, ...splitEvenly(count - 1, stack, gap, 'x')];
    }
    case 'center-main': {
      if (count === 1) return [{ ...area }];
      if (count === 2) return computeTilingRects('main-stack', count, area, gap, ratio);
      // Main centred; the rest alternate left/right stacks (1,3,5… left,
      // 2,4,6… right) so window order reads outward from the main.
      const sideCount = count - 1;
      const leftCount = Math.ceil(sideCount / 2);
      const rightCount = sideCount - leftCount;
      const mainWidth = Math.round((area.width - gap * 2) * ratio);
      const sideWidth = Math.round((area.width - mainWidth - gap * 2) / 2);
      const left: WindowRect = { ...area, width: sideWidth };
      const main: WindowRect = {
        ...area,
        x: area.x + sideWidth + gap,
        width: mainWidth,
      };
      const right: WindowRect = {
        ...area,
        x: area.x + sideWidth + gap + mainWidth + gap,
        width: area.width - sideWidth - mainWidth - gap * 2,
      };
      const leftRects = splitEvenly(leftCount, left, gap, 'y');
      const rightRects = splitEvenly(rightCount, right, gap, 'y');
      const rects: WindowRect[] = [main];
      for (let index = 0; index < leftCount; index++) {
        const leftRect = leftRects[index];
        if (leftRect) rects.push(leftRect);
        const rightRect = rightRects[index];
        if (index < rightCount && rightRect) rects.push(rightRect);
      }
      return rects;
    }
    case 'bsp':
      return bspRects(count, area, gap, area.width >= area.height ? 'x' : 'y');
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
        const [first, second] = splitPair(rest, gap, axis);
        rects.push(first);
        rest = second;
      }
      return rects;
    }
  }
}

/**
 * Balanced binary-space partition: recursively halve the window set,
 * splitting each region along its longer axis, so every window keeps a
 * usable aspect ratio at any count (unlike spiral's shrinking tail).
 * Leaf order is the window order tilingSplitTree mirrors.
 */
function bspRects(count: number, area: WindowRect, gap: number, axis: 'x' | 'y'): WindowRect[] {
  if (count === 1) return [{ ...area }];
  const firstCount = Math.ceil(count / 2);
  const [first, second] = splitPair(area, gap, axis);
  const next = axis === 'x' ? 'y' : 'x';
  return [
    ...bspRects(firstCount, first!, gap, next),
    ...bspRects(count - firstCount, second!, gap, next),
  ];
}

/**
 * Exact integer partition: boundaries are rounded cumulatively, so the
 * parts plus gaps sum to the area size exactly at any nesting depth.
 * Rounding each part independently (the previous shape) let nested
 * BSP/spiral splits drift past the area edge by a pixel per level, and
 * spiral's shrinking tail eventually produced negative sizes. The gap
 * shrinks when the area is too small to hold it, never below zero, so
 * sizes stay non-negative.
 */
/** Halve an area; both halves always exist for a pair split. */
function splitPair(area: WindowRect, gap: number, axis: 'x' | 'y'): [WindowRect, WindowRect] {
  const [first = area, second = area] = splitEvenly(2, area, gap, axis);
  return [first, second];
}

function splitEvenly(count: number, area: WindowRect, gap: number, axis: 'x' | 'y'): WindowRect[] {
  const size = axis === 'x' ? area.width : area.height;
  const effectiveGap =
    count > 1 ? Math.max(0, Math.min(gap, Math.floor(size / count))) : Math.max(0, gap);
  const inner = size - effectiveGap * (count - 1);
  const boundary = (index: number) =>
    Math.round((index * inner) / count) + Math.min(index, count - 1) * effectiveGap;
  return Array.from({ length: count }, (_, index) => {
    const start = boundary(index);
    const length = boundary(index + 1) - (index + 1 < count ? effectiveGap : 0) - start;
    return axis === 'x'
      ? { x: area.x + start, y: area.y, width: length, height: area.height }
      : { x: area.x, y: area.y + start, width: area.width, height: length };
  });
}
