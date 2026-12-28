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

export type {
  DocumentStyle,
  DocumentStyleKind,
  ResolvedDocumentStyle,
  StyleCharacter,
  StyleTextAlign,
} from './styles/part-01';
/** Split into declaration parts under ./styles/ so no single file is a god-file. */
export {
  characterStyleCss,
  DOCUMENT_STYLES,
  documentStyle,
  headingStyleId,
  isUserStyleId,
  normalizeStyleId,
  paragraphStyleCss,
  resolveDocumentStyle,
  styleCatalogue,
  styleCharacterCss,
} from './styles/part-01';
export type { CapturedFormatting, StyleShortcutEvent } from './styles/part-02';
export {
  customStyleCssRules,
  exportStylesJson,
  importStylesJson,
  mergeImportedStyles,
  normalizeCustomStyles,
  styleDescription,
  styleFromSelection,
  styleShortcutMatches,
  stylesInUse,
  styleUpdatedFromSelection,
  typstStyleDefinitions,
  typstStyleFunction,
} from './styles/part-02';
