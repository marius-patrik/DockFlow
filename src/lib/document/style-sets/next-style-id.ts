import { type DocumentStyle, documentStyle } from '../styles';

/** Style for the following paragraph on Enter (next-style chaining). */
export function nextStyleId(
  styleId: string,
  catalogue: DocumentStyle[],
): string {
  const style = documentStyle(styleId, catalogue);
  if (!style || style.kind !== 'paragraph') return 'normal';
  const next = style.next ? documentStyle(style.next, catalogue) : null;
  return next && next.kind === 'paragraph' ? next.id : 'normal';
}
