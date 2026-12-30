/**
 * Document styles (Word Home > Styles): the built-in Quick Styles
 * catalogue as data. A paragraph style is stored as a `styleId` attr
 * on paragraph/heading nodes, a character style as the
 * `characterStyle` mark; neither bakes formatting into the document.
 * Rendering resolves the style through its based-on chain and layers
 * direct formatting on top, in the editor (inline CSS) and on the
 * server (Typst style functions emitted by the serializer). Pure
 * helpers shared by the editor extension and the Typst serializer.
 */

/** Split into declaration parts under ./styles/ so no single file is a god-file. */
export { characterStyleCss } from './styles/character-style-css';
export { customStyleCssRules } from './styles/custom-style-css-rules';
export { documentStyle } from './styles/document-style';
export type {
  DocumentStyle,
  DocumentStyleKind,
  StyleCharacter,
  StyleTextAlign,
} from './styles/document-styles';
export { DOCUMENT_STYLES } from './styles/document-styles';
export { exportStylesJson } from './styles/export-styles-json';
export { headingStyleId } from './styles/heading-style-id';
export { importStylesJson } from './styles/import-styles-json';
export { isUserStyleId } from './styles/is-user-style-id';
export { mergeImportedStyles } from './styles/merge-imported-styles';
export { normalizeCustomStyles } from './styles/normalize-custom-styles';
export { normalizeStyleId } from './styles/normalize-style-id';
export { paragraphStyleCss } from './styles/paragraph-style-css';
export { resolveDocumentStyle } from './styles/resolve-document-style';
export { styleCatalogue } from './styles/style-catalogue';
export { styleDescription } from './styles/style-description';
export { styleFromSelection } from './styles/style-from-selection';
export { styleShortcutMatches } from './styles/style-shortcut-matches';
export type { CapturedFormatting } from './styles/style-shortcut-types';
export { styleUpdatedFromSelection } from './styles/style-updated-from-selection';
export { stylesInUse } from './styles/styles-in-use';
export { typstStyleDefinitions } from './styles/typst-style-definitions';
export { typstStyleFunction } from './styles/typst-style-function';
