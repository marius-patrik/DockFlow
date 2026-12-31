import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type { Swatch, SwatchColorMode, VectorDocument } from '../model';
import { tintHex } from '../tint-hex';
import { clamp } from './clamp';
import type { SwatchOptionsPatch } from './colour-system-types';
import { defineColor } from './define-color';

/** Swatch Options dialog semantics: definition edits redefine the hex. */
export function setSwatchOptions(
  doc: VectorDocument,
  swatchId: string,
  patch: SwatchOptionsPatch,
): VectorDocument {
  return {
    ...doc,
    swatches: doc.swatches.map((s) => {
      if (s.id !== swatchId) return s;
      const next: Swatch = { ...s, ...omitUndefined({ ...patch }) };
      if (patch.values && (patch.colorMode ?? s.colorMode))
        next.color = defineColor(patch.colorMode ?? (s.colorMode as SwatchColorMode), patch.values);
      if (s.tintOf && patch.tint !== undefined) {
        const parent = doc.swatches.find((p) => p.id === s.tintOf);
        if (parent) next.color = tintHex(parent.color, clamp(patch.tint, 0, 100));
        next.tint = clamp(patch.tint, 0, 100);
      }
      return next;
    }),
  };
}
