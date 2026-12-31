import { hexToRgba } from './hex-to-rgba';
import type { SubtitleStyle } from './part-01';

/** ::cue CSS for native WebVTT tracks, scoped to one video element. */
export function subtitleCueCss(selector: string, style: SubtitleStyle): string {
  const outline =
    style.outlineWidthPx > 0
      ? `text-shadow: ${style.outlineWidthPx}px 0 0 ${style.outlineColor}, -${style.outlineWidthPx}px 0 0 ${style.outlineColor}, 0 ${style.outlineWidthPx}px 0 ${style.outlineColor}, 0 -${style.outlineWidthPx}px 0 ${style.outlineColor};`
      : '';
  return `${selector}::cue { font-family: ${style.fontFamily}; font-size: ${style.fontSizePercent}%; color: ${style.color}; background-color: ${hexToRgba(style.backgroundColor, style.backgroundOpacity)}; font-weight: ${style.bold ? '700' : '400'}; ${outline} }`;
}
