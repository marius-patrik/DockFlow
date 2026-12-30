import { contrastRatio } from './contrast-ratio';

/** Black or white text, whichever reads better on `background`. */
export function bestTextOn(background: string): { colour: '#000000' | '#FFFFFF'; ratio: number } {
  const onBlack = contrastRatio(background, '#000000');
  const onWhite = contrastRatio(background, '#FFFFFF');
  return onBlack >= onWhite
    ? { colour: '#000000', ratio: onBlack }
    : { colour: '#FFFFFF', ratio: onWhite };
}
