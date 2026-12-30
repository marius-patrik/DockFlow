import { DEFAULT_NOTE_OPTIONS, NOTE_FORMATS, type NoteOptions } from './references';
import { clamp } from './references-clamp';
import { oneOf } from './references-one-of';
import { str } from './references-str';

export function normalizeNoteOptions(value: unknown): NoteOptions {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    location: oneOf(
      v.location,
      ['page-bottom', 'below-text', 'end-of-section', 'end-of-document'] as const,
      'page-bottom',
    ),
    columns: Math.round(clamp(v.columns, 1, 4, 1)),
    format: oneOf(v.format, NOTE_FORMATS, 'decimal'),
    startAt: Math.round(clamp(v.startAt, 0, 9999, 1)),
    restart: oneOf(v.restart, ['continuous', 'each-page', 'each-section'] as const, 'continuous'),
    separator: str(v.separator, 200) || DEFAULT_NOTE_OPTIONS.separator,
    continuationSeparator:
      str(v.continuationSeparator, 200) || DEFAULT_NOTE_OPTIONS.continuationSeparator,
    continuationNotice: str(v.continuationNotice, 200),
  };
}
