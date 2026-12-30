import { type CharacterFormat, LIGATURE_MODES, type LigatureMode } from './character-format';

/** Inverse of openTypeFeatures for the Typst parser. */
export function characterFormatFromOpenTypeFeatures(
  features: Record<string, number>,
): Pick<
  CharacterFormat,
  'ligatures' | 'numberForm' | 'numberSpacing' | 'stylisticSet' | 'contextualAlternates'
> {
  const kinds: string[] = [];
  if (features.liga) kinds.push('standard');
  if (features.clig) kinds.push('contextual');
  if (features.hlig) kinds.push('historical');
  if (features.dlig) kinds.push('discretionary');
  const ligatureTags = ['liga', 'clig', 'hlig', 'dlig'].filter((tag) => tag in features);
  const ligatures: LigatureMode | null = !ligatureTags.length
    ? null
    : kinds.length === 0
      ? 'none'
      : kinds.length === 4
        ? 'all'
        : kinds.length === 1
          ? (kinds[0] as LigatureMode)
          : ((kinds.join('-') as LigatureMode) ?? null);
  const stylistic = Object.keys(features).find((tag) => /^ss\d{2}$/.test(tag) && features[tag]);
  return {
    ligatures: ligatures && LIGATURE_MODES.includes(ligatures) ? ligatures : null,
    numberForm: features.lnum ? 'lining' : features.onum ? 'oldstyle' : null,
    numberSpacing: features.tnum ? 'tabular' : features.pnum ? 'proportional' : null,
    stylisticSet: stylistic ? Number(stylistic.slice(2)) : null,
    contextualAlternates: 'calt' in features ? Boolean(features.calt) : null,
  };
}
