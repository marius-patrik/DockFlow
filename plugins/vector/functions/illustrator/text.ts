import type { Subpath, Vec } from './model';

/** Illustrator text sizes (pt): new point/area text, type-on-path,
 * template headlines and dimension labels. Document content, not UI. */
export const ILLUSTRATOR_TEXT_FONT_SIZE = {
  point: 48,
  path: 32,
  templateHeadline: 32,
  dimensionLabel: 11,
} as const;

// --- Case / punctuation / find-replace --------------------------------------
export type CaseMode = 'upper' | 'lower' | 'title' | 'sentence';

// --- Hyphenation -------------------------------------------------------------
export const VOWELS: Record<string, string> = {
  en: 'aeiouyAEIOUY',
  cs: 'aeiouyáéěíóúůýAEIOUYÁÉĚÍÓÚŮÝ',
  sk: 'aeiouyáäéíóôúýAEIOUYÁÄÉÍÓÔÚÝ',
};

// --- Wrapping ----------------------------------------------------------------
export interface WrappedLine {
  text: string;
  /** Advance width in points (measured). */
  width: number;
  paragraphIndex: number;
  firstOfParagraph: boolean;
  lastOfParagraph: boolean;
  hyphenated: boolean;
}

export type Measure = (text: string) => number;

// --- Type on a path ------------------------------------------------------------
export interface ShapedGlyph {
  /** Outline subpaths in em units, y-up, origin at glyph origin. */
  subpaths: Subpath[];
  advance: number; // em
  cluster: number;
}

export interface PathSample {
  point: Vec;
  tangent: Vec; // unit
  length: number; // cumulative
}
export { changeCase } from './change-case';
export { createOutlines } from './create-outlines';
export { defaultCharacterAttrs } from './default-character-attrs';
export { findReplaceInDocument } from './find-replace-in-document';
export { smartPunctuation } from './smart-punctuation';
export { threadChain } from './thread-chain';
export { transformDocumentText } from './transform-document-text';
