/**
 * Document Design tab engine (Word §5, .agents/notes/requirements/document-design.md):
 * theme / colour / font / effects / style-set / spacing catalogues as
 * data, junk-repair normalisation, apply operations, derived style
 * overrides, .thmx (OOXML theme) XML round-trip, saved-theme library
 * normalisation, editor CSS variables and Typst preamble clauses.
 * Pure; shared by the Design bar, the server procedures and the
 * Typst preamble.
 */

/** Split into declaration parts under ./design/ so no single file is a god-file. */
export { applyColourSet } from './design/apply-colour-set';
export { applyFontPair } from './design/apply-font-pair';
export { applySpacingSet } from './design/apply-spacing-set';
export { borderArtGlyph } from './design/border-art-glyph';
export {
  BACKGROUND_PATTERNS,
  BACKGROUND_TEXTURES,
  BORDER_ART,
  COLOUR_SETS,
  DEFAULT_DOCUMENT_DESIGN,
  DOCUMENT_THEMES,
  EFFECTS_SETS,
  FONT_PAIRS,
  SPACING_SETS,
  STYLE_SETS,
  WATERMARK_GALLERY,
} from './design/design-catalogue';
export { designCssVariables } from './design/design-css-variables';
export { designFromTheme } from './design/design-from-theme';
export type { SavedTheme } from './design/design-storage';
export { DEFAULT_DESIGN_STORAGE_KEY, SAVED_THEMES_STORAGE_KEY } from './design/design-storage';
export { designStyleOverrides } from './design/design-style-overrides';
export { designTypst } from './design/design-typst';
export { normalizeDocumentDesign } from './design/normalize-document-design';
export { normalizeSavedThemes } from './design/normalize-saved-themes';
export { pageBackgroundCss } from './design/page-background-css';
export { pageBorderCss } from './design/page-border-css';
export { parseThmxXml } from './design/parse-thmx-xml';
export { saveThemeToLibrary } from './design/save-theme-to-library';
export { themeToThmxXml } from './design/theme-to-thmx-xml';
