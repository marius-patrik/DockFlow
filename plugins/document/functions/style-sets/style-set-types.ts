import type { DocumentStyle } from '../styles';

/** Document defaults a style set stamps onto Normal (Word docDefaults). */
export interface StyleDocDefaults {
  fontFamily: string | null;
  fontSizePt: number | null;
  lineSpacingMultiple: number | null;
  spaceAfterPt: number | null;
  color: string | null;
}

/**
 * A style set (Word Design > Style Set): a coherent bundle of built-in
 * style overrides plus document defaults. Applying a set replaces the
 * document's built-in overrides; user styles survive.
 */
export interface DocumentStyleSet {
  id: string;
  name: string;
  description: string;
  docDefaults: StyleDocDefaults;
  /** Full style definitions (built-in overrides and/or user styles). */
  overrides: DocumentStyle[];
  /** User-saved set (built-in sets ship in code). */
  custom: boolean;
}
