import type { CSSProperties } from 'react';
import { type PinnedDockAlign, type PinnedDockPosition } from '@/lib/pinned-placement';

/** Dock placement geometry: edge offset, alignment, auto-hide slide. */
export function dockGeometry(
  position: PinnedDockPosition,
  align: PinnedDockAlign,
  offset: number,
  hidden: boolean,
) {
  const horizontal = position === 'bottom' || position === 'top';
  const alignClass = horizontal
    ? { start: 'left-0', center: 'left-1/2 -translate-x-1/2', end: 'right-0' }[align]
    : { start: 'top-0', center: 'top-1/2 -translate-y-1/2', end: 'bottom-0' }[align];
  const edgeStyle: CSSProperties = { [position]: offset };
  const marginKey = horizontal
    ? align === 'start'
      ? 'marginLeft'
      : 'marginRight'
    : align === 'start'
      ? 'marginTop'
      : 'marginBottom';
  const alignStyle: CSSProperties = align === 'center' ? {} : { [marginKey]: offset };
  const hideAxis = horizontal ? 'translateY' : 'translateX';
  const hideSign = position === 'bottom' || position === 'right' ? 1 : -1;
  const hideTransform = hidden
    ? `${hideAxis}(calc(${hideSign * 100}% + ${hideSign * (offset - 2)}px))`
    : undefined;
  const tooltipSide = { bottom: 'top', top: 'bottom', left: 'right', right: 'left' }[position] as
    | 'top'
    | 'right'
    | 'bottom'
    | 'left';
  const origin = `${position} center`;
  return { alignClass, edgeStyle, alignStyle, hideTransform, tooltipSide, origin };
}
