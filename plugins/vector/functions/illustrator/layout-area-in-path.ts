import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { flattenSubpath, type Subpath, type Vec } from './model';
import { scanlineSpans } from './scanline-spans';
import type { Measure } from './text';
import type { AreaLine } from './type-system';
import { wrapText } from './wrap-text';

/**
 * Lay text inside a closed path: each line's available width comes from the
 * scanline span at that baseline (widest span), inset applied. Lines that
 * fall outside the shape are skipped downward until text or shape ends.
 */
export function layoutAreaInPath(
  text: string,
  subpaths: Subpath[],
  opts: {
    origin: Vec;
    leading: number;
    firstBaselineOffset: number;
    inset?: number;
    measure: Measure;
    hyphenate?: boolean;
    language?: string;
    maxLines?: number;
  },
): { lines: AreaLine[]; overflow: string } {
  const inset = opts.inset ?? 0;
  const ys = subpaths.flatMap((sp) => flattenSubpath(sp, 16).map((p) => p.y));
  const bottom = Math.max(...ys, opts.origin.y);
  const lines: AreaLine[] = [];
  let remaining = text;
  let y = opts.origin.y + opts.firstBaselineOffset;
  let guard = 0;
  while (remaining.trim() && y <= bottom && guard++ < 500) {
    const spans = scanlineSpans(subpaths, y - opts.leading * 0.35)
      .map((s) => ({ x0: s.x0 + inset, x1: s.x1 - inset }))
      .filter((s) => s.x1 - s.x0 > 8)
      .sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0));
    if (!spans.length) {
      y += opts.leading;
      continue;
    }
    const span = spans[0];
    if (span === undefined) break;
    const wrapped = wrapText(
      remaining,
      opts.measure,
      () => span.x1 - span.x0,
      omitUndefined({ hyphenate: opts.hyphenate, language: opts.language, maxLines: 1 }),
    );
    const line = wrapped.lines[0];
    if (!line) break;
    lines.push({
      text: line.text,
      x: span.x0,
      y,
      width: line.width,
      available: span.x1 - span.x0,
      hyphenated: line.hyphenated,
      paragraphIndex: line.paragraphIndex,
      lastOfParagraph: line.lastOfParagraph,
    });
    // Consume the placed words (hyphenated fragment stays joined).
    const placed = line.hyphenated ? line.text.replace(/-$/, '') : line.text;
    const idx = remaining.indexOf(placed.split(' ')[0] ?? placed);
    remaining = remaining.slice(idx + placed.length).replace(/^\s+/, '');
    y += opts.leading;
    if (opts.maxLines && lines.length >= opts.maxLines) break;
  }
  return { lines, overflow: remaining.trim() };
}
