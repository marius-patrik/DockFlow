/**
 * Document Design tab engine (Word §5, docs/plans/document-design.md):
 * theme / colour / font / effects / style-set / spacing catalogues as
 * data, junk-repair normalisation, apply operations, derived style
 * overrides, .thmx (OOXML theme) XML round-trip, saved-theme library
 * normalisation, editor CSS variables and Typst preamble clauses.
 * Pure; shared by the Design bar, the server procedures and the
 * Typst preamble.
 */

export type { ColourSet, DocumentTheme, FontPair, SpacingSet, StyleSet } from './design/part-01';
/** Split into declaration parts under ./design/ so no single file is a god-file. */
export {
  applyColourSet,
  applyFontPair,
  applySpacingSet,
  BACKGROUND_PATTERNS,
  BACKGROUND_TEXTURES,
  BORDER_ART,
  COLOUR_SETS,
  DEFAULT_DOCUMENT_DESIGN,
  DEFAULT_PAGE_BACKGROUND,
  DEFAULT_PAGE_BORDER,
  DEFAULT_WATERMARK,
  DOCUMENT_THEMES,
  designFromTheme,
  EFFECTS_SETS,
  FONT_PAIRS,
  normalizeDocumentDesign,
  normalizeThemeColours,
  SPACING_SETS,
  STYLE_SETS,
  spacingSetOf,
  styleSetOf,
  WATERMARK_GALLERY,
} from './design/part-01';
export type { SavedTheme } from './design/part-02';
export {
  borderArtGlyph,
  DEFAULT_DESIGN_STORAGE_KEY,
  designCssVariables,
  designStyleOverrides,
  designTypst,
  normalizeSavedThemes,
  pageBackgroundCss,
  pageBorderCss,
  parseThmxXml,
  SAVED_THEMES_STORAGE_KEY,
  saveThemeToLibrary,
  themeToThmxXml,
} from './design/part-02';
