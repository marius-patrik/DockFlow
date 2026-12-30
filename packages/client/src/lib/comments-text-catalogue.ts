import {
  DATE_FORMATS,
  EMOJI_CATEGORIES,
  EQUATION_GALLERY,
  EQUATION_STRUCTURES,
  OLE_PROGRAMS,
  SYMBOL_FONTS,
  SYMBOL_SUBSETS,
  WORDART_STYLES,
} from '@dockflow/plugin-slide/functions/slide-comments-text';

export function commentsTextCatalogue() {
  return {
    wordArt: WORDART_STYLES.map(({ id, label }) => ({ id, label })),
    dateFormats: DATE_FORMATS.map(({ id, label }) => ({ id, label })),
    equations: EQUATION_GALLERY,
    structures: EQUATION_STRUCTURES,
    symbolSubsets: SYMBOL_SUBSETS.map(({ id, label }) => ({ id, label })),
    symbolFonts: SYMBOL_FONTS,
    emojiCategories: EMOJI_CATEGORIES.map(({ id, label }) => ({ id, label })),
    olePrograms: OLE_PROGRAMS,
    inkEquation: 'status-only' as const,
  };
}
