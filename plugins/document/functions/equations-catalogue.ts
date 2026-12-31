import {
  DEFAULT_EQUATION_OPTIONS,
  EQUATION_CONTEXTS,
  MATH_AUTOCORRECT,
  NOTATION_PRESETS,
} from './equations';
import { EQUATION_STRUCTURES, MATH_SYMBOL_GALLERIES } from './equations-galleries';
import { EQUATION_GALLERY } from './symbols';

export function equationsCatalogue() {
  return {
    structures: EQUATION_STRUCTURES,
    structureKinds: [...new Set(EQUATION_STRUCTURES.map((entry) => entry.kind))],
    symbolGalleries: MATH_SYMBOL_GALLERIES,
    gallery: EQUATION_GALLERY,
    notationPresets: NOTATION_PRESETS,
    contexts: EQUATION_CONTEXTS,
    options: DEFAULT_EQUATION_OPTIONS,
    autoCorrect: MATH_AUTOCORRECT,
  };
}
