import { partOfSpeech } from './part-of-speech';
import { syllableSplit } from './syllable-split';
import type { ImmersiveSettings } from './view';

export function immersiveTransform(text: string, settings: ImmersiveSettings) {
  const words = text.split(/\s+/).filter(Boolean);
  return {
    words: words.map((word) => ({
      word,
      syllables: settings.syllables ? syllableSplit(word) : [word],
      pos: settings.partsOfSpeech ? partOfSpeech(word) : null,
      picture: settings.pictureDictionary ? word.toLowerCase().replace(/[^a-z]/g, '') : null,
    })),
    columnWidthCh: { narrow: 40, moderate: 65, wide: 90 }[settings.columnWidth],
    lineHeight: { normal: 1.5, loose: 1.9, 'very-loose': 2.3 }[settings.textSpacing],
    letterSpacingEm: settings.textSpacing === 'normal' ? 0 : 0.04,
  };
}
