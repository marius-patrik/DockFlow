import { DOCUMENT_STYLES, type DocumentStyle } from './document-styles';
import { resolveDocumentStyle } from './resolve-document-style';
import { styleCharacterCss } from './style-character-css';

/** Inline CSS for a character style mark. */
export function characterStyleCss(
  id: unknown,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): string {
  const resolved = resolveDocumentStyle(id, catalogue);
  if (resolved?.style.kind !== 'character') return '';
  return styleCharacterCss(resolved);
}
