import type { ParsedSlideRange } from '@dockflow/plugin-slide/functions/slide-print';

/** Parse a PowerPoint custom print range: comma/semicolon separated
 * slide numbers and "from-to" spans. Order is preserved, duplicates
 * collapse to their first occurrence, and every bad token is named in
 * `errors` instead of being silently dropped. */
export function parseSlideRange(text: string, slideCount: number): ParsedSlideRange {
  const slides: number[] = [];
  const errors: string[] = [];
  const seen = new Set<number>();
  const push = (slide: number) => {
    if (!seen.has(slide)) {
      seen.add(slide);
      slides.push(slide);
    }
  };
  const tokens = text
    .split(/[,;]/)
    .map((token) => token.trim())
    .filter(Boolean);
  if (tokens.length === 0) errors.push('empty-range');
  for (const token of tokens) {
    const span = token.match(/^(\d+)\s*-\s*(\d+)$/);
    const single = token.match(/^\d+$/);
    if (span) {
      const from = Number(span[1]);
      const to = Number(span[2]);
      if (from > to) {
        errors.push(`reversed-range:${token}`);
      } else if (from < 1 || to > slideCount) {
        errors.push(`out-of-range:${token}`);
      } else {
        for (let slide = from; slide <= to; slide++) push(slide);
      }
    } else if (single) {
      const slide = Number(token);
      if (slide < 1 || slide > slideCount) errors.push(`out-of-range:${token}`);
      else push(slide);
    } else {
      errors.push(`invalid-token:${token}`);
    }
  }
  return { slides, errors };
}
