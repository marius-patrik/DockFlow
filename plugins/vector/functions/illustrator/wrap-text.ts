import type { Measure, WrappedLine } from './text';
import { hyphenationPoints } from './text-hyphenation-points';

/**
 * Greedy line breaking for area type. `widthForLine` gives the available
 * width (points) for a line given its paragraph/first-line state, so indents
 * and wrap-around shapes plug in. Overflow beyond maxLines is returned.
 */
export function wrapText(
  text: string,
  measure: Measure,
  widthForLine: (paragraphIndex: number, firstOfParagraph: boolean) => number,
  opts: { hyphenate?: boolean; language?: string; maxLines?: number } = {},
): { lines: WrappedLine[]; overflow: string } {
  const lines: WrappedLine[] = [];
  const paragraphs = text.split('\n');
  for (let p = 0; p < paragraphs.length; p++) {
    const words = (paragraphs[p] ?? '').split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push({
        text: '',
        width: 0,
        paragraphIndex: p,
        firstOfParagraph: true,
        lastOfParagraph: true,
        hyphenated: false,
      });
      continue;
    }
    let current = '';
    let first = true;
    const push = (lineText: string, hyphenated: boolean) => {
      lines.push({
        text: lineText,
        width: measure(lineText),
        paragraphIndex: p,
        firstOfParagraph: first,
        lastOfParagraph: false,
        hyphenated,
      });
      first = false;
    };
    let i = 0;
    while (i < words.length) {
      const word = words[i];
      if (word === undefined) break;
      const candidate = current ? `${current} ${word}` : word;
      const available = widthForLine(p, first);
      if (measure(candidate) <= available || !current) {
        if (measure(candidate) <= available) {
          current = candidate;
          i++;
          continue;
        }
        // Single word wider than the line: hyphenate or hard-break.
        if (opts.hyphenate) {
          const points = hyphenationPoints(word, opts.language);
          const fit = [...points]
            .reverse()
            .find((pt) => measure(`${word.slice(0, pt)}-`) <= available);
          if (fit) {
            push(`${word.slice(0, fit)}-`, true);
            words[i] = word.slice(fit);
            continue;
          }
        }
        push(word, false);
        i++;
        continue;
      }
      push(current, false);
      current = '';
    }
    if (current) push(current, false);
    const last = lines[lines.length - 1];
    if (last && last.paragraphIndex === p) last.lastOfParagraph = true;
  }
  if (opts.maxLines !== undefined && lines.length > opts.maxLines) {
    const overflowLines = lines.splice(opts.maxLines);
    return { lines, overflow: overflowLines.map((l) => l.text).join(' ') };
  }
  return { lines, overflow: '' };
}
