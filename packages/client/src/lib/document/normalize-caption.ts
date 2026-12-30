import { CAPTION_NUMBER_FORMATS, type Caption } from './references';
import { oneOf } from './references-one-of';
import { str } from './references-str';

export function normalizeCaption(value: unknown): Omit<Caption, 'display' | 'number' | 'chapter'> {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    label: str(v.label, 100) || 'Figure',
    text: str(v.text, 2000),
    position: oneOf(v.position, ['above', 'below'] as const, 'below'),
    numberFormat: oneOf(v.numberFormat, CAPTION_NUMBER_FORMATS, 'decimal'),
    includeChapter: v.includeChapter === true,
    chapterSeparator: oneOf(v.chapterSeparator, ['-', '.', ':', '–'] as const, '-'),
    excludeLabel: v.excludeLabel === true,
  };
}
