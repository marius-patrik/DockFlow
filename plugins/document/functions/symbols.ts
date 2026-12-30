/**
 * Word Insert > Symbols engine (parity §3 Symbols): symbol fonts and
 * Unicode subsets, special characters, emoji picker data, recently
 * used symbols, AutoCorrect assignment, equation gallery with linear
 * source → Unicode preview / Typst math conversion, and ink-equation
 * template recognition. Pure data + text logic; no DOM.
 * Contract: .agents/notes/requirements/document-symbols.md.
 */

/** Split into declaration parts under ./symbols/ so no single file is a god-file. */
export { assignSymbolAutoCorrect } from './symbols/assign-symbol-auto-correct';
export type { InkStroke } from './symbols/equation-and-ink';
export { EQUATION_GALLERY } from './symbols/equation-and-ink';
export { equationPreview } from './symbols/equation-preview';
export { equationTypst } from './symbols/equation-typst';
export { normalizeEquation } from './symbols/normalize-equation';
export { normalizeRecentSymbols } from './symbols/normalize-recent-symbols';
export { pushRecentSymbol } from './symbols/push-recent-symbol';
export { recognizeInkEquation } from './symbols/recognize-ink-equation';
export { searchEmoji } from './symbols/search-emoji';
export { searchSymbols } from './symbols/search-symbols';
export { symbolCatalogue } from './symbols/symbol-catalogue';
export type { EquationPreset } from './symbols/symbol-model';
export {
  EMOJI_CATEGORIES,
  SPECIAL_CHARACTERS,
  SYMBOL_FONTS,
  SYMBOL_SUBSETS,
} from './symbols/symbol-model';
