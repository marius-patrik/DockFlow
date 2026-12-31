import type { HyphenationOptions, JustificationOptions } from './model';
import type { Measure } from './text';
import { hyphenationPoints } from './text-hyphenation-points';
import type { ComposedLine } from './type-system';

/**
 * Adobe Paragraph Composer equivalent: dynamic-programming optimum-fit over
 * word breakpoints minimising squared slack (+ hyphen penalty scaled by the
 * hyphenation slider), honouring hyphenation options. Single-line composer
 * is the greedy wrapText path; both share the measure callback.
 */
export function composeParagraph(
  text: string,
  measure: Measure,
  available: number,
  opts: {
    hyphenation?: HyphenationOptions;
    language?: string;
    justification?: JustificationOptions;
  } = {},
): ComposedLine[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const h = opts.hyphenation;
  // Break opportunities: word ends + hyphen points inside long words.
  interface Token {
    text: string;
    wordIndex: number;
    hyphenBreak: boolean;
  }
  const tokens: Token[] = [];
  words.forEach((word, wi) => {
    const canHyphen =
      h && word.length > h.wordsLongerThan && (h.hyphenateCapitalised || !/^\p{Lu}/u.test(word));
    const points = canHyphen
      ? hyphenationPoints(word, opts.language).filter(
          (pt) => pt >= h.afterFirst && word.length - pt >= h.beforeLast,
        )
      : [];
    let start = 0;
    for (const pt of points) {
      tokens.push({ text: word.slice(start, pt), wordIndex: wi, hyphenBreak: true });
      start = pt;
    }
    tokens.push({ text: word.slice(start), wordIndex: wi, hyphenBreak: false });
  });
  const lineText = (from: number, to: number) => {
    let out = '';
    for (let i = from; i <= to; i++) {
      const token = tokens[i];
      if (!token) continue;
      if (i > from && tokens[i - 1]?.hyphenBreak) out += token.text;
      else out += (out ? ' ' : '') + token.text;
    }
    return out + (tokens[to]?.hyphenBreak ? '-' : '');
  };
  const n = tokens.length;
  const cost = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
  const next = new Array<number>(n).fill(-1);
  const hyphenPenalty = 400 * (1 + (h?.slider ?? 0.5) * 4);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i; j < n; j++) {
      const w = measure(lineText(i, j));
      if (w > available && j > i) break;
      const slack = Math.max(0, available - w);
      const isLast = j === n - 1;
      const lineCost =
        (isLast ? slack * 0.01 : slack * slack) + (tokens[j]?.hyphenBreak ? hyphenPenalty : 0);
      const total = lineCost + (isLast ? 0 : (cost[j + 1] ?? Number.POSITIVE_INFINITY));
      if (total < (cost[i] ?? Number.POSITIVE_INFINITY)) {
        cost[i] = total;
        next[i] = j;
      }
      if (w > available) break;
    }
  }
  const lines: ComposedLine[] = [];
  let i = 0;
  let hyphenRun = 0;
  while (i < n && (next[i] ?? -1) >= 0) {
    const j = next[i];
    if (j === undefined) break;
    const t = lineText(i, j);
    const hyphenated = tokens[j]?.hyphenBreak ?? false;
    hyphenRun = hyphenated ? hyphenRun + 1 : 0;
    lines.push({
      text: t,
      width: measure(t),
      slack: Math.max(0, available - measure(t)),
      hyphenated,
    });
    i = j + 1;
  }
  return lines;
}
