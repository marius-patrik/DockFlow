export interface TerminalLinkRange {
  start: number;
  end: number;
  url: string;
}

const URL_PATTERN = /https?:\/\/[^\s<>"'()[\]{}]+/g;

/** HTTP(S) link ranges in one terminal line, trailing punctuation trimmed. */
export function terminalLinkRanges(text: string): TerminalLinkRange[] {
  const ranges: TerminalLinkRange[] = [];
  for (const match of text.matchAll(URL_PATTERN)) {
    const raw = match[0].replace(/[.,;:!?]+$/, '');
    if (!raw) continue;
    ranges.push({ start: match.index, end: match.index + raw.length, url: raw });
  }
  return ranges;
}
