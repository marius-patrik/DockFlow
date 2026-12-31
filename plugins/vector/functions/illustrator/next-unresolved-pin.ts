import type { CommentPin } from './accessibility';

export function nextUnresolvedPin(pins: CommentPin[], currentId: string | null): CommentPin | null {
  if (pins.length === 0) return null;
  const start = pins.findIndex((p) => p.id === currentId);
  for (let step = 1; step <= pins.length; step++) {
    const pin = pins[(start + step + pins.length) % pins.length];
    if (pin && !pin.resolved) return pin;
  }
  return null;
}
