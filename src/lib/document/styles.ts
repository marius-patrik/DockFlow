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
export {
  DOCUMENT_STYLES,
  styleCatalogue,
  documentStyle,
  normalizeStyleId,
  isUserStyleId,
  headingStyleId,
  resolveDocumentStyle,
  styleCharacterCss,
  paragraphStyleCss,
  characterStyleCss,
} from './styles/part-01';
export type {
  DocumentStyleKind,
  StyleTextAlign,
  StyleCharacter,
  DocumentStyle,
  ResolvedDocumentStyle,
} from './styles/part-01';
export {
  typstStyleFunction,
  typstStyleDefinitions,
  stylesInUse,
  normalizeCustomStyles,
  styleFromSelection,
  styleUpdatedFromSelection,
  styleDescription,
  customStyleCssRules,
  exportStylesJson,
  importStylesJson,
  mergeImportedStyles,
  styleShortcutMatches,
} from './styles/part-02';
export type { CapturedFormatting, StyleShortcutEvent } from './styles/part-02';
