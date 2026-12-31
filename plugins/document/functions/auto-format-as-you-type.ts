import { type AutoFormatResult, FRACTIONS, SYMBOLS } from './core-editing';

/**
 * AutoFormat as you type, applied to the just-completed token/line:
 * fractions, ordinals (1st → 1ˢᵗ), symbol sequences, bare URLs/emails
 * as hyperlinks, ---/===/*** border lines, +---+ table skeletons and
 * markdown-style heading/list prefixes Word also recognises.
 */
export function autoFormatAsYouType(line: string): AutoFormatResult {
  const trimmed = line.trim();
  if (/^[-=_*~#]{3,}$/.test(trimmed)) return { text: '', kind: 'border' };
  if (/^\+[-=+]+\+$/.test(trimmed)) return { text: '', kind: 'table' };
  const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
  if (heading) return { text: heading[2] ?? '', kind: 'heading', level: heading[1]!.length };
  const list = /^([-*+]|\d+[.)])\s+(.*)$/.exec(trimmed);
  if (list) return { text: list[2] ?? '', kind: 'list' };
  let text = line;
  let kind: AutoFormatResult['kind'] = 'none';
  for (const [from, to] of Object.entries(FRACTIONS)) {
    if (text.includes(from)) {
      text = text.split(from).join(to);
      kind = 'fraction';
    }
  }
  for (const [from, to] of Object.entries(SYMBOLS)) {
    if (text.includes(from)) {
      text = text.split(from).join(to);
      kind = 'symbol';
    }
  }
  const ordinal = text.replace(
    /(\d)(st|nd|rd|th)\b/g,
    (_m, d: string, s: string) =>
      d +
      s
        .replace(/s/g, 'ˢ')
        .replace(/t/g, 'ᵗ')
        .replace(/n/g, 'ⁿ')
        .replace(/d/g, 'ᵈ')
        .replace(/r/g, 'ʳ')
        .replace(/h/g, 'ʰ'),
  );
  if (ordinal !== text) {
    text = ordinal;
    kind = 'ordinal';
  }
  if (/^(https?:\/\/|www\.)\S+$/.test(trimmed) || /^[\w.+-]+@[\w-]+\.[\w.]+$/.test(trimmed)) {
    return { text: trimmed, kind: 'hyperlink' };
  }
  return { text, kind };
}
