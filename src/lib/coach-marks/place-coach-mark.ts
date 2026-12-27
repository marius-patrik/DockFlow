export interface CoachMarkPlacement {
  left: number;
  top: number;
  side: 'above' | 'below' | 'centre';
}

const GAP = 12;
const MARGIN = 12;

/** Card position near the anchor, clamped inside the viewport. */
export function placeCoachMark(input: {
  anchor: { left: number; top: number; width: number; height: number } | null;
  card: { width: number; height: number };
  viewport: { width: number; height: number };
}): CoachMarkPlacement {
  const { anchor, card, viewport } = input;
  const clampLeft = (left: number) =>
    Math.min(Math.max(left, MARGIN), Math.max(MARGIN, viewport.width - card.width - MARGIN));
  const clampTop = (top: number) =>
    Math.min(Math.max(top, MARGIN), Math.max(MARGIN, viewport.height - card.height - MARGIN));
  if (!anchor) {
    return {
      left: clampLeft((viewport.width - card.width) / 2),
      top: clampTop((viewport.height - card.height) / 2),
      side: 'centre',
    };
  }
  const belowTop = anchor.top + anchor.height + GAP;
  const fitsBelow = belowTop + card.height + MARGIN <= viewport.height;
  const aboveTop = anchor.top - GAP - card.height;
  const side = fitsBelow || aboveTop < MARGIN ? 'below' : 'above';
  return {
    left: clampLeft(anchor.left + anchor.width / 2 - card.width / 2),
    top: clampTop(side === 'below' ? belowTop : aboveTop),
    side,
  };
}
