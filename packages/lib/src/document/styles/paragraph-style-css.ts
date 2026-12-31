import { paragraphFormatStyle } from '@dockflow/lib/document/paragraph-format-style';
import { DOCUMENT_STYLES, type DocumentStyle } from '@dockflow/lib/document/styles/document-styles';
import { resolveDocumentStyle } from '@dockflow/lib/document/styles/resolve-document-style';
import { styleCharacterCss } from '@dockflow/lib/document/styles/style-character-css';

/**
 * Inline CSS for a paragraph style: resolved paragraph + character
 * properties. Direct formatting layers after this in the editor, so
 * it wins per property. Normal is the document default and renders
 * nothing (page setup drives size/spacing), matching Word where
 * Normal is the baseline other styles deviate from.
 */
export function paragraphStyleCss(
  id: unknown,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): string {
  const resolved = resolveDocumentStyle(id, catalogue);
  if (
    resolved?.style.kind !== 'paragraph' ||
    (resolved.style.id === 'normal' && !resolved.style.custom)
  ) {
    return '';
  }
  const parts: string[] = [];
  const paragraphCss = paragraphFormatStyle(resolved.paragraph);
  if (paragraphCss) parts.push(paragraphCss);
  if (resolved.textAlign) parts.push(`text-align: ${resolved.textAlign}`);
  const characterCss = styleCharacterCss(resolved);
  if (characterCss) parts.push(characterCss);
  return parts.join('; ');
}
