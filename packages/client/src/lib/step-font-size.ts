import { FONT_SIZES } from '@dockflow/plugin-slide/functions/slide-font';

export function stepFontSize(size: number, direction: 1 | -1): number {
  if (direction === 1) {
    const next = FONT_SIZES.find((s) => s > size);
    return next ?? Math.min(200, size + 8);
  }
  const prev = [...FONT_SIZES].reverse().find((s) => s < size);
  return prev ?? Math.max(6, size - 1);
}
