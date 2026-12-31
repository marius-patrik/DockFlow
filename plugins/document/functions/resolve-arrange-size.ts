import type { ObjectArrange, RelativeSize } from './arrange';

/** Size with lock-aspect + relative-size resolution against a page box. */
export function resolveArrangeSize(
  arrange: ObjectArrange,
  natural: { widthCm: number; heightCm: number },
  pageBox: { widthCm: number; heightCm: number; marginCm: number },
): { widthCm: number; heightCm: number } {
  const relative = (size: RelativeSize | null, page: number) =>
    size
      ? ((size.relativeTo === 'page' ? page : page - pageBox.marginCm * 2) * size.percent) / 100
      : null;
  let widthCm =
    relative(arrange.relativeWidth, pageBox.widthCm) ?? arrange.widthCm ?? natural.widthCm;
  let heightCm =
    relative(arrange.relativeHeight, pageBox.heightCm) ?? arrange.heightCm ?? natural.heightCm;
  if (arrange.lockAspect && natural.widthCm > 0 && natural.heightCm > 0) {
    const ratio = natural.heightCm / natural.widthCm;
    if (arrange.widthCm || arrange.relativeWidth) heightCm = widthCm * ratio;
    else if (arrange.heightCm || arrange.relativeHeight) widthCm = heightCm / ratio;
  }
  return {
    widthCm: Math.round(widthCm * 1000) / 1000,
    heightCm: Math.round(heightCm * 1000) / 1000,
  };
}
