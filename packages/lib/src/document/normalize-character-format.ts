import {
  type CharacterFormat,
  EAST_ASIAN_LAYOUTS,
  type EastAsianLayout,
  ENCLOSE_SHAPES,
  type EncloseShape,
  LIGATURE_MODES,
  type LigatureMode,
  MAX_FIT_TEXT_WIDTH_CM,
  MAX_FONT_SIZE_PT,
  MAX_POSITION_PT,
  MAX_SCALE_PERCENT,
  MAX_SPACING_PT,
  MAX_STYLISTIC_SET,
  MIN_FIT_TEXT_WIDTH_CM,
  MIN_FONT_SIZE_PT,
  MIN_SCALE_PERCENT,
  RUBY_ALIGNS,
  type RubyAlign,
  TEXT_EFFECTS,
  type TextEffect,
  UNDERLINE_STYLES,
  type UnderlineStyle,
} from '@dockflow/lib/document/character-format';

function clampedNumber(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : null;
}

function languageTag(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const tag = value.trim();
  if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(tag)) return null;
  const [primary, ...rest] = tag.split('-');
  return [
    primary!.toLowerCase(),
    ...rest.map((part) => (part.length === 2 ? part.toUpperCase() : part)),
  ].join('-');
}

function hexColour(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;
}

export function normalizeCharacterFormat(
  attrs: Record<string, unknown> | null | undefined,
): CharacterFormat {
  const raw = attrs ?? {};
  const family =
    typeof raw.fontFamily === 'string' && raw.fontFamily.trim()
      ? raw.fontFamily.trim().slice(0, 100)
      : null;
  const size =
    typeof raw.fontSizePt === 'number' && Number.isFinite(raw.fontSizePt)
      ? Math.min(MAX_FONT_SIZE_PT, Math.max(MIN_FONT_SIZE_PT, raw.fontSizePt))
      : null;
  const style = UNDERLINE_STYLES.includes(raw.underlineStyle as UnderlineStyle)
    ? (raw.underlineStyle as UnderlineStyle)
    : null;
  const scale = clampedNumber(raw.scalePercent, MIN_SCALE_PERCENT, MAX_SCALE_PERCENT);
  const spacing = clampedNumber(raw.spacingPt, -MAX_SPACING_PT, MAX_SPACING_PT);
  const position = clampedNumber(raw.positionPt, -MAX_POSITION_PT, MAX_POSITION_PT);
  const effect = TEXT_EFFECTS.includes(raw.textEffect as TextEffect)
    ? (raw.textEffect as TextEffect)
    : null;
  return {
    fontFamily: family,
    fontSizePt: size,
    underlineStyle: style,
    underlineColor: style ? hexColour(raw.underlineColor) : null,
    scalePercent: scale === 100 ? null : scale,
    spacingPt: spacing === 0 ? null : spacing,
    positionPt: position === 0 ? null : position,
    kerningPt: clampedNumber(raw.kerningPt, MIN_FONT_SIZE_PT, MAX_FONT_SIZE_PT),
    textEffect: effect,
    effectColor: effect ? hexColour(raw.effectColor) : null,
    shadingColor: hexColour(raw.shadingColor),
    borderColor: hexColour(raw.borderColor),
    ligatures: LIGATURE_MODES.includes(raw.ligatures as LigatureMode)
      ? (raw.ligatures as LigatureMode)
      : null,
    numberForm:
      raw.numberForm === 'lining' || raw.numberForm === 'oldstyle' ? raw.numberForm : null,
    numberSpacing:
      raw.numberSpacing === 'proportional' || raw.numberSpacing === 'tabular'
        ? raw.numberSpacing
        : null,
    stylisticSet: (() => {
      const set = clampedNumber(raw.stylisticSet, 1, MAX_STYLISTIC_SET);
      return set === null ? null : Math.round(set);
    })(),
    contextualAlternates:
      raw.contextualAlternates === true || raw.contextualAlternates === 'true'
        ? true
        : raw.contextualAlternates === false || raw.contextualAlternates === 'false'
          ? false
          : null,
    language: languageTag(raw.language),
    enclose: ENCLOSE_SHAPES.includes(raw.enclose as EncloseShape)
      ? (raw.enclose as EncloseShape)
      : null,
    encloseStyle:
      ENCLOSE_SHAPES.includes(raw.enclose as EncloseShape) &&
      (raw.encloseStyle === 'shrink' || raw.encloseStyle === 'enlarge')
        ? raw.encloseStyle
        : null,
    rubyText: (() => {
      if (typeof raw.rubyText !== 'string') return null;
      // Brackets/backslashes would break the Typst stack the guide
      // serialises to; phonetic text never needs them.
      const text = raw.rubyText
        .replace(/[[\]\\]/g, '')
        .trim()
        .slice(0, 100);
      return text || null;
    })(),
    rubyAlign:
      typeof raw.rubyText === 'string' &&
      raw.rubyText.trim() &&
      RUBY_ALIGNS.includes(raw.rubyAlign as RubyAlign)
        ? (raw.rubyAlign as RubyAlign)
        : null,
    fitTextWidthCm: clampedNumber(raw.fitTextWidthCm, MIN_FIT_TEXT_WIDTH_CM, MAX_FIT_TEXT_WIDTH_CM),
    eastAsianLayout: EAST_ASIAN_LAYOUTS.includes(raw.eastAsianLayout as EastAsianLayout)
      ? (raw.eastAsianLayout as EastAsianLayout)
      : null,
  };
}
