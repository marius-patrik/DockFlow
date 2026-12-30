import { assignSymbolAutoCorrect } from '@dockflow/plugin-document/functions/symbols/assign-symbol-auto-correct';
import { equationPreview } from '@dockflow/plugin-document/functions/symbols/equation-preview';
import { equationTypst } from '@dockflow/plugin-document/functions/symbols/equation-typst';
import { normalizeEquation } from '@dockflow/plugin-document/functions/symbols/normalize-equation';
import { normalizeRecentSymbols } from '@dockflow/plugin-document/functions/symbols/normalize-recent-symbols';
import { recognizeInkEquation } from '@dockflow/plugin-document/functions/symbols/recognize-ink-equation';
import { symbolCatalogue } from '@dockflow/plugin-document/functions/symbols/symbol-catalogue';
import { pushRecentSymbol } from '../push-recent-symbol';
import { searchEmoji } from '../search-emoji';
import { searchSymbols } from '../search-symbols';

/**
 * Word Insert > Symbols engine (parity §3 Symbols): symbol fonts and
 * Unicode subsets, special characters, emoji picker data, recently
 * used symbols, AutoCorrect assignment, equation gallery with linear
 * source → Unicode preview / Typst math conversion, and ink-equation
 * template recognition. Pure data + text logic; no DOM.
 * Contract: .agents/requirements/document-symbols.md.
 */

export type { EquationPreset } from '@dockflow/plugin-document/functions/symbols/part-01';
export {
  EMOJI_CATEGORIES,
  SPECIAL_CHARACTERS,
  SYMBOL_FONTS,
  SYMBOL_SUBSETS,
} from '@dockflow/plugin-document/functions/symbols/part-01';
export { EQUATION_GALLERY } from '@dockflow/plugin-document/functions/symbols/part-02';
export type { InkStroke } from './draw';
/** Split into declaration parts under ./symbols/ so no single file is a god-file. */
export {
  assignSymbolAutoCorrect,
  equationPreview,
  equationTypst,
  normalizeEquation,
  normalizeRecentSymbols,
  pushRecentSymbol,
  recognizeInkEquation,
  searchEmoji,
  searchSymbols,
  symbolCatalogue,
};
