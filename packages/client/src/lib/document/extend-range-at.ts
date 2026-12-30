import type { ExtendLevel, TextRange } from './autocorrect';
import { paragraphRangeAt } from './paragraph-range-at';
import { sentenceRangeAt } from './sentence-range-at';
import { wordRangeAt } from './word-range-at';

export function extendRangeAt(text: string, offset: number, level: ExtendLevel): TextRange {
  switch (level) {
    case 'word':
      return wordRangeAt(text, offset);
    case 'sentence':
      return sentenceRangeAt(text, offset);
    case 'paragraph':
      return paragraphRangeAt(text, offset);
    case 'document':
      return { from: 0, to: text.length };
  }
}
