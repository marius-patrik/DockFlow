/**
 * Word Insert > Symbols engine (parity §3 Symbols): symbol fonts and
 * Unicode subsets, special characters, emoji picker data, recently
 * used symbols, AutoCorrect assignment, equation gallery with linear
 * source → Unicode preview / Typst math conversion, and ink-equation
 * template recognition. Pure data + text logic; no DOM.
 * Contract: .agents/requirements/document-symbols.md.
 */

export type { EquationPreset } from '@dockflow/plugin-document/functions/symbols/part-01';
/** Split into declaration parts under ./symbols/ so no single file is a god-file. */
export {
  assignSymbolAutoCorrect,
  EMOJI_CATEGORIES,
  normalizeEquation,
  normalizeRecentSymbols,
  pushRecentSymbol,
  SPECIAL_CHARACTERS,
  SYMBOL_FONTS,
  SYMBOL_SUBSETS,
  searchEmoji,
  searchSymbols,
  symbolCatalogue,
} from '@dockflow/plugin-document/functions/symbols/part-01';
export type { InkStroke } from './draw';
export {
  EQUATION_GALLERY,
  equationPreview,
  equationTypst,
  recognizeInkEquation,
} from '@dockflow/plugin-document/functions/symbols/part-02';
