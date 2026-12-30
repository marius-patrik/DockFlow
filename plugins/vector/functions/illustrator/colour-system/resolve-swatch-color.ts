import type { Swatch, VectorDocument } from '../model';
import { tintHex } from '../tint-hex';

/** Resolved colour of a swatch, following tint parents live. */
export function resolveSwatchColor(doc: VectorDocument, swatch: Swatch): string {
  if (swatch.tintOf) {
    const parent = doc.swatches.find((s) => s.id === swatch.tintOf);
    if (parent) return tintHex(parent.color, swatch.tint ?? 100);
  }
  return swatch.color;
}
