/**
 * Document Design tab engine (Word §5, docs/plans/document-design.md):
 * theme / colour / font / effects / style-set / spacing catalogues as
 * data, junk-repair normalisation, apply operations, derived style
 * overrides, .thmx (OOXML theme) XML round-trip, saved-theme library
 * normalisation, editor CSS variables and Typst preamble clauses.
 * Pure; shared by the Design bar, the server procedures and the
 * Typst preamble.
 */

/** Split into declaration parts under ./design/ so no single file is a god-file. */
export {
  DOCUMENT_THEMES,
  COLOUR_SETS,
  FONT_PAIRS,
  EFFECTS_SETS,
  STYLE_SETS,
  SPACING_SETS,
  WATERMARK_GALLERY,
  BORDER_ART,
  BACKGROUND_PATTERNS,
  BACKGROUND_TEXTURES,
  DEFAULT_WATERMARK,
  DEFAULT_PAGE_BACKGROUND,
  DEFAULT_PAGE_BORDER,
  DEFAULT_DOCUMENT_DESIGN,
  normalizeThemeColours,
  normalizeDocumentDesign,
  designFromTheme,
  applyColourSet,
  applyFontPair,
  applySpacingSet,
  styleSetOf,
  spacingSetOf,
} from './design/part-01';
export type { DocumentTheme, ColourSet, FontPair, StyleSet, SpacingSet } from './design/part-01';
export {
  designStyleOverrides,
  designCssVariables,
  pageBackgroundCss,
  pageBorderCss,
  borderArtGlyph,
  SAVED_THEMES_STORAGE_KEY,
  DEFAULT_DESIGN_STORAGE_KEY,
  normalizeSavedThemes,
  saveThemeToLibrary,
  themeToThmxXml,
  parseThmxXml,
  designTypst,
} from './design/part-02';
export type { SavedTheme } from './design/part-02';
