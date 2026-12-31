import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { DocumentSetup } from './lifecycle';
import { clamp } from './lifecycle-clamp';
import { normalizeDocument, type VectorDocument } from './model';

export function applyDocumentSetup(
  doc: VectorDocument,
  setup: PartialUndefined<DocumentSetup>,
): VectorDocument {
  const next = normalizeDocument(structuredClone(doc));
  if (setup.unit && setup.unit !== 'ft-in' && setup.unit !== 'pica')
    next.viewPrefs.rulerUnit = setup.unit;
  if (setup.bleed) {
    const bleed = { ...next.bleed, ...setup.bleed };
    for (const side of ['top', 'right', 'bottom', 'left'] as const)
      bleed[side] = clamp(bleed[side], 0, 2000);
    if (setup.bleedLinked) {
      bleed.right = bleed.top;
      bleed.bottom = bleed.top;
      bleed.left = bleed.top;
    }
    next.bleed = bleed;
  }
  if (setup.transparencyGrid)
    next.transparencyGrid = { ...next.transparencyGrid, ...setup.transparencyGrid };
  if (setup.rasterEffectsResolution)
    next.rasterEffectsResolution = clamp(setup.rasterEffectsResolution, 36, 1200);
  return next;
}
