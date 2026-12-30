import type { AutoFormatLine } from '@dockflow/plugin-slide/functions/slide-editing';

/** `- ` / `* ` / `• ` bullets and `1. ` / `1) ` numbering at line start. */
export function autoFormatLine(line: string): AutoFormatLine {
  const bullet = line.match(/^\s*([-*•·])\s+(.*)$/);
  if (bullet) {
    return { listType: 'bullet', bulletChar: '•', numberStart: 1, text: bullet[2] ?? '' };
  }
  const numbered = line.match(/^\s*(\d{1,3})[.)]\s+(.*)$/);
  if (numbered) {
    return {
      listType: 'number',
      bulletChar: '•',
      numberStart: Number(numbered[1]),
      text: numbered[2] ?? '',
    };
  }
  return { listType: 'none', bulletChar: '•', numberStart: 1, text: line };
}
