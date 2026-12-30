import type { AutoFormatBlockKind } from './autocorrect';

/** AutoFormat-as-you-type block patterns (Word: # heading, * bullet…). */
export function autoFormatBlock(line: string): { kind: AutoFormatBlockKind; text: string } | null {
  const heading = line.match(/^(#{1,3})\s+(.+)$/);
  if (heading?.[1] && heading[2]) {
    return {
      kind: `heading${heading[1].length}` as AutoFormatBlockKind,
      text: heading[2],
    };
  }
  const bullet = line.match(/^[*•-]\s+(.+)$/);
  if (bullet?.[1]) return { kind: 'bullet', text: bullet[1] };
  const ordered = line.match(/^\d+[.)]\s+(.+)$/);
  if (ordered?.[1]) return { kind: 'ordered', text: ordered[1] };
  const quote = line.match(/^>\s+(.+)$/);
  if (quote?.[1]) return { kind: 'quote', text: quote[1] };
  if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
    return { kind: 'horizontalRule', text: '' };
  }
  return null;
}
