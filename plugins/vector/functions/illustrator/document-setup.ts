import type { DocumentSetup } from './lifecycle';
import type { VectorDocument } from './model';

export function documentSetup(doc: VectorDocument): DocumentSetup {
  return {
    unit: doc.viewPrefs.rulerUnit,
    bleed: { ...doc.bleed },
    bleedLinked:
      doc.bleed.top === doc.bleed.right &&
      doc.bleed.top === doc.bleed.bottom &&
      doc.bleed.top === doc.bleed.left,
    transparencyGrid: { ...doc.transparencyGrid },
    rasterEffectsResolution: doc.rasterEffectsResolution,
    typeOptions: { superscriptSize: 58.3, subscriptSize: 58.3, smallCapsSize: 70 },
  };
}
