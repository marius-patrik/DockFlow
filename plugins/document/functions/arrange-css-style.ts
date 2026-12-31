import { isDefaultArrange } from './is-default-arrange';
import { normalizeObjectArrange } from './normalize-object-arrange';

/**
 * Editor + HTML-export style for an arrange state. Square/tight/
 * through float to the wrap side (largest resolves by horizontal
 * alignment), top-and-bottom clears, behind/front position
 * absolutely from the anchor with z-index either side of the text.
 */
export function arrangeCssStyle(raw: unknown): string {
  const arrange = normalizeObjectArrange(raw);
  if (isDefaultArrange(arrange)) return '';
  const parts: string[] = [];
  if (arrange.hidden) parts.push('visibility:hidden');
  if (arrange.widthCm) parts.push(`width:${arrange.widthCm}cm`);
  if (arrange.heightCm) parts.push(`height:${arrange.heightCm}cm`);
  if (arrange.relativeWidth) parts.push(`width:${arrange.relativeWidth.percent}%`);
  if (arrange.relativeHeight) parts.push(`height:${arrange.relativeHeight.percent}%`);
  const transforms = [
    arrange.rotation ? `rotate(${arrange.rotation}deg)` : '',
    arrange.flipH ? 'scaleX(-1)' : '',
    arrange.flipV ? 'scaleY(-1)' : '',
  ].filter(Boolean);
  if (transforms.length) parts.push(`transform:${transforms.join(' ')}`);
  const d = arrange.distanceCm;
  const floatSide =
    arrange.wrapSide === 'left'
      ? 'right'
      : arrange.wrapSide === 'right'
        ? 'left'
        : arrange.horizontal.align === 'right' || arrange.horizontal.align === 'outside'
          ? 'right'
          : 'left';
  if (arrange.wrap === 'square' || arrange.wrap === 'tight' || arrange.wrap === 'through') {
    parts.push(`float:${floatSide}`);
    parts.push(`margin:${d.top}cm ${d.right}cm ${d.bottom}cm ${d.left}cm`);
    if (
      (arrange.wrap === 'tight' || arrange.wrap === 'through') &&
      arrange.wrapPoints.length >= 3
    ) {
      const polygon = arrange.wrapPoints.map((p) => `${p.x}% ${p.y}%`).join(',');
      parts.push(`shape-outside:polygon(${polygon})`);
      parts.push(`shape-margin:${Math.max(d.left, d.right)}cm`);
    }
  } else if (arrange.wrap === 'top-bottom') {
    parts.push('display:block', 'clear:both');
    const alignMargin =
      arrange.horizontal.align === 'right'
        ? 'margin-left:auto'
        : arrange.horizontal.align === 'centre'
          ? 'margin-left:auto;margin-right:auto'
          : '';
    if (alignMargin) parts.push(alignMargin);
    parts.push(`margin-top:${d.top}cm`, `margin-bottom:${d.bottom}cm`);
  } else if (arrange.wrap === 'behind' || arrange.wrap === 'front') {
    parts.push('position:absolute');
    parts.push(
      arrange.horizontal.align === 'right'
        ? `right:${-arrange.horizontal.offsetCm}cm`
        : arrange.horizontal.align === 'centre'
          ? 'left:50%;translate:-50% 0'
          : `left:${arrange.horizontal.offsetCm}cm`,
    );
    parts.push(
      arrange.vertical.align === 'bottom'
        ? `bottom:${-arrange.vertical.offsetCm}cm`
        : `top:${arrange.vertical.offsetCm}cm`,
    );
    parts.push(`z-index:${arrange.wrap === 'behind' ? -1 + arrange.zOrder : 1 + arrange.zOrder}`);
  } else if (arrange.zOrder) {
    parts.push('position:relative', `z-index:${arrange.zOrder}`);
  }
  return parts.join(';');
}
