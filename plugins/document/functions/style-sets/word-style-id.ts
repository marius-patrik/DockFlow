import type { DocumentStyle } from '../styles';

/** Word styleId form: "Heading 1" -> "Heading1", user ids verbatim. */
export function wordStyleId(style: DocumentStyle): string {
  if (style.id.startsWith('user-')) return style.id;
  return style.name.replace(/[^A-Za-z0-9]/g, '');
}
