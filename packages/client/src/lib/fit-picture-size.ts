import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/** Fit a picture inside the slide keeping aspect; cascade multi-insert. */
export function fitPictureSize(
  natural: { w: number; h: number },
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
  index = 0,
): { x: number; y: number; w: number; h: number } {
  const maxW = deck.widthIn - 1.4;
  const maxH = deck.heightIn - 1.4;
  const aspect = natural.w > 0 && natural.h > 0 ? natural.w / natural.h : 4 / 3;
  let w = maxW;
  let h = w / aspect;
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }
  const offset = (index % 6) * 0.35;
  return {
    x: Math.max(0.2, (deck.widthIn - w) / 2 + offset),
    y: Math.max(0.2, (deck.heightIn - h) / 2 + offset),
    w,
    h,
  };
}
