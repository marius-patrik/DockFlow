import type { PictureFormat } from './picture-format';

/** Editor/HTML rendering of a picture format, as a style string. */
export function pictureCssStyle(format: PictureFormat): string {
  const parts: string[] = [];
  if (format.widthCm) parts.push(`width:${format.widthCm}cm`);
  if (format.heightCm) parts.push(`height:${format.heightCm}cm`);
  const filters: string[] = [];
  if (format.brightness) filters.push(`brightness(${1 + format.brightness / 100})`);
  if (format.contrast) filters.push(`contrast(${1 + format.contrast / 100})`);
  if (format.saturation) filters.push(`saturate(${1 + format.saturation / 100})`);
  if (filters.length) parts.push(`filter:${filters.join(' ')}`);
  const { left, top, right, bottom } = format.crop;
  if (left || top || right || bottom) {
    parts.push(`clip-path:inset(${top}% ${right}% ${bottom}% ${left}%)`);
  }
  if (format.borderColor && format.borderWidthPt > 0) {
    parts.push(`border:${format.borderWidthPt}pt solid ${format.borderColor}`);
  }
  return parts.join(';');
}
