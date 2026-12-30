/**
 * Document Design tab engine (Word §5, .agents/requirements/document-design.md):
 * theme / colour / font / effects / style-set / spacing catalogues as
 * data, junk-repair normalisation, apply operations, derived style
 * overrides, .thmx (OOXML theme) XML round-trip, saved-theme library
 * normalisation, editor CSS variables and Typst preamble clauses.
 * Pure; shared by the Design bar, the server procedures and the
 * Typst preamble.
 */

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
  DOCUMENT_THEMES,
  designFromTheme,
  EFFECTS_SETS,
  FONT_PAIRS,
  normalizeDocumentDesign,
  SPACING_SETS,
  STYLE_SETS,
  WATERMARK_GALLERY,
} from '@dockflow/plugin-document/functions/design/part-01';
export type { SavedTheme } from '@dockflow/plugin-document/functions/design/part-02';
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
} from '@dockflow/plugin-document/functions/design/part-02';
