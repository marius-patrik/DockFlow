import type { DictationSegment } from './dictation';

/** Render segments to plain text (actions as paragraph/line breaks). */
export function dictationPlainText(segments: DictationSegment[]): string {
  return segments
    .map((segment) =>
      segment.kind === 'text'
        ? segment.text
        : segment.action === 'new-paragraph'
          ? '\n\n'
          : segment.action === 'new-line'
            ? '\n'
            : '',
    )
    .join('');
}
