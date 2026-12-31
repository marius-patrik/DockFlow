import {
  DOCUMENT_STYLES,
  type DocumentStyle,
  STYLES_BY_ID,
} from '@dockflow/lib/document/styles/document-styles';

export function documentStyle(
  id: unknown,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): DocumentStyle | null {
  if (typeof id !== 'string') return null;
  if (catalogue === DOCUMENT_STYLES) return STYLES_BY_ID.get(id) ?? null;
  return catalogue.find((style) => style.id === id) ?? null;
}
