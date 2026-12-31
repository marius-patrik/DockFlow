import {
  DOCUMENT_STYLES,
  type DocumentStyle,
  STYLES_BY_ID,
} from '@dockflow/lib/document/styles/document-styles';

/**
 * Built-ins merged with the document's custom styles. A custom entry
 * with a built-in id overrides it (Word modify/reset); new user
 * styles append in priority order.
 */
export function styleCatalogue(custom: DocumentStyle[] = []): DocumentStyle[] {
  if (!custom.length) return DOCUMENT_STYLES;
  const overrides = new Map(custom.map((style) => [style.id, style]));
  const merged = DOCUMENT_STYLES.map((style) => overrides.get(style.id) ?? style);
  const added = custom
    .filter((style) => !STYLES_BY_ID.has(style.id))
    .sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
  return [...merged, ...added];
}
