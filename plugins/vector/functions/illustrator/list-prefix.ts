import type { ParagraphAttrs } from './model';

/** List prefix for a paragraph (bullet / number), Illustrator-style. */
export function listPrefix(list: ParagraphAttrs['list'], paragraphIndex: number): string {
  if (list === 'bullet') return '•\t';
  if (list === 'number') return `${paragraphIndex + 1}.\t`;
  return '';
}
