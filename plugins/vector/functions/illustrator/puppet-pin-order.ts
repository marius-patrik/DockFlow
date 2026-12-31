import type { PuppetPin } from './transform-system';

/** Pins sorted back-to-front for overlap rendering; depth defaults to order. */
export function puppetPinOrder(pins: PuppetPin[]): number[] {
  return pins
    .map((pin, index) => ({ index, depth: pin.depth ?? index }))
    .sort((a, b) => a.depth - b.depth)
    .map((entry) => entry.index);
}
