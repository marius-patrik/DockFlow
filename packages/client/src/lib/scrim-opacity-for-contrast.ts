import { contrastRatio } from './contrast-ratio';
import { blendHex } from './music-accessibility-blend-hex';

/**
 * Opacity of a scrim (opposite of the text colour) over `background`
 * so `text` reaches `target` contrast. 0 when it already does.
 */
export function scrimOpacityForContrast(
  background: string,
  text: '#000000' | '#FFFFFF',
  target = 4.5,
): number {
  if (contrastRatio(background, text) >= target) return 0;
  const scrim = text === '#FFFFFF' ? '#000000' : '#FFFFFF';
  let low = 0;
  let high = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (contrastRatio(blendHex(background, scrim, mid), text) >= target) high = mid;
    else low = mid;
  }
  return Math.ceil(high * 100) / 100;
}
