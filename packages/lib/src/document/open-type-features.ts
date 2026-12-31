import type { CharacterFormat } from '@dockflow/lib/document/character-format';

/**
 * OpenType feature switches for a format, as tag -> 0/1. Shared by the
 * editor CSS (font-feature-settings) and the Typst serializer
 * (#text(features: (...))). Explicit 0s matter: Word's "none" and
 * single-kind ligature choices turn the other kinds off.
 */
export function openTypeFeatures(format: CharacterFormat): Array<[string, 0 | 1]> {
  const features: Array<[string, 0 | 1]> = [];
  if (format.ligatures) {
    const on = (kind: string) =>
      format.ligatures === 'all' || format.ligatures?.split('-').includes(kind) ? 1 : 0;
    features.push(
      ['liga', on('standard') as 0 | 1],
      ['clig', on('contextual') as 0 | 1],
      ['hlig', on('historical') as 0 | 1],
      ['dlig', on('discretionary') as 0 | 1],
    );
  }
  if (format.numberForm) {
    features.push(
      ['lnum', format.numberForm === 'lining' ? 1 : 0],
      ['onum', format.numberForm === 'oldstyle' ? 1 : 0],
    );
  }
  if (format.numberSpacing) {
    features.push(
      ['pnum', format.numberSpacing === 'proportional' ? 1 : 0],
      ['tnum', format.numberSpacing === 'tabular' ? 1 : 0],
    );
  }
  if (format.stylisticSet) {
    features.push([`ss${String(format.stylisticSet).padStart(2, '0')}`, 1]);
  }
  if (format.contextualAlternates !== null) {
    features.push(['calt', format.contextualAlternates ? 1 : 0]);
  }
  return features;
}
