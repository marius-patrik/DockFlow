/**
 * Word Insert > Symbols engine (parity §3 Symbols): symbol fonts and
 * Unicode subsets, special characters, emoji picker data, recently
 * used symbols, AutoCorrect assignment, equation gallery with linear
 * source → Unicode preview / Typst math conversion, and ink-equation
 * template recognition. Pure data + text logic; no DOM.
 * Contract: docs/plans/document-symbols.md.
 */

/** Split into declaration parts under ./symbols/ so no single file is a god-file. */
export {
  SYMBOL_FONTS,
  SYMBOL_SUBSETS,
  symbolCatalogue,
  searchSymbols,
  SPECIAL_CHARACTERS,
  EMOJI_CATEGORIES,
  searchEmoji,
  RECENT_SYMBOL_LIMIT,
  normalizeRecentSymbols,
  pushRecentSymbol,
  assignSymbolAutoCorrect,
  normalizeEquation,
} from './symbols/part-01';
export type {
  SymbolFont,
  SymbolSubset,
  SymbolEntry,
  SpecialCharacter,
  EmojiCategory,
  Equation,
  EquationPreset,
} from './symbols/part-01';
export {
  EQUATION_GALLERY,
  equationPreview,
  equationTypst,
  recognizeInkEquation,
} from './symbols/part-02';
export type { InkPoint, InkStroke, InkCandidate } from './symbols/part-02';
