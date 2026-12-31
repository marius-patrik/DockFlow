import type { ParagraphAttrs } from './model';

export const defaultParagraphAttrs = (): ParagraphAttrs => ({
  align: 'left',
  firstLineIndent: 0,
  leftIndent: 0,
  rightIndent: 0,
  spaceBefore: 0,
  spaceAfter: 0,
  hyphenate: false,
  language: 'en',
  list: 'none',
  hangingPunctuation: false,
});
