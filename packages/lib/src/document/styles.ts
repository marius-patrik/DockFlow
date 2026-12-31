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
export { characterStyleCss } from '@dockflow/lib/document/styles/character-style-css';
export { customStyleCssRules } from '@dockflow/lib/document/styles/custom-style-css-rules';
export { documentStyle } from '@dockflow/lib/document/styles/document-style';
export type {
  DocumentStyle,
  DocumentStyleKind,
  StyleCharacter,
  StyleTextAlign,
} from '@dockflow/lib/document/styles/document-styles';
export { DOCUMENT_STYLES } from '@dockflow/lib/document/styles/document-styles';
export { exportStylesJson } from '@dockflow/lib/document/styles/export-styles-json';
export { headingStyleId } from '@dockflow/lib/document/styles/heading-style-id';
export { importStylesJson } from '@dockflow/lib/document/styles/import-styles-json';
export { isUserStyleId } from '@dockflow/lib/document/styles/is-user-style-id';
export { mergeImportedStyles } from '@dockflow/lib/document/styles/merge-imported-styles';
export { normalizeCustomStyles } from '@dockflow/lib/document/styles/normalize-custom-styles';
export { normalizeStyleId } from '@dockflow/lib/document/styles/normalize-style-id';
export { paragraphStyleCss } from '@dockflow/lib/document/styles/paragraph-style-css';
export { resolveDocumentStyle } from '@dockflow/lib/document/styles/resolve-document-style';
export { styleCatalogue } from '@dockflow/lib/document/styles/style-catalogue';
export { styleDescription } from '@dockflow/lib/document/styles/style-description';
export { styleFromSelection } from '@dockflow/lib/document/styles/style-from-selection';
export { styleShortcutMatches } from '@dockflow/lib/document/styles/style-shortcut-matches';
export type { CapturedFormatting } from '@dockflow/lib/document/styles/style-shortcut-types';
export { styleUpdatedFromSelection } from '@dockflow/lib/document/styles/style-updated-from-selection';
export { stylesInUse } from '@dockflow/lib/document/styles/styles-in-use';
export { typstStyleDefinitions } from '@dockflow/lib/document/styles/typst-style-definitions';
export { typstStyleFunction } from '@dockflow/lib/document/styles/typst-style-function';
