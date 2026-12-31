import type { Measure } from './text';

/** Fit Headline: font size that makes the text span the frame width. */
export function fitHeadlineSize(
  text: string,
  frameWidth: number,
  measureAt: (size: number) => Measure,
): number {
  const w = measureAt(100)(text);
  return w > 0 ? Math.round((frameWidth / w) * 100 * 10) / 10 : 100;
}
