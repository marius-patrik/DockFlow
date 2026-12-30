import type {
  ParsedSlideRange,
  PrintRangeSpec,
} from '@dockflow/plugin-slide/functions/slide-print';
import { parseSlideRange } from './parse-slide-range';

/** Resolve a print-range spec to the concrete 1-based slide list.
 * Hidden slides are excluded unless `includeHidden` is set, matching
 * PowerPoint's "print hidden slides" option. Invalid custom ranges
 * surface their parse errors and print nothing. */
export function resolvePrintSlides(
  spec: PrintRangeSpec,
  deck: { slideCount: number; hidden?: number[]; includeHidden?: boolean },
): ParsedSlideRange {
  const { slideCount } = deck;
  let slides: number[] = [];
  let errors: string[] = [];
  if (spec.kind === 'all') {
    slides = Array.from({ length: slideCount }, (_, index) => index + 1);
  } else if (spec.kind === 'current') {
    if (spec.current === undefined || spec.current < 1 || spec.current > slideCount) {
      errors = [`out-of-range:${spec.current ?? ''}`];
    } else {
      slides = [spec.current];
    }
  } else if (spec.kind === 'selection') {
    const parsed = parseSlideRange((spec.selection ?? []).join(','), slideCount);
    slides = [...parsed.slides].sort((a, b) => a - b);
    errors = parsed.errors;
  } else {
    const parsed = parseSlideRange(spec.custom ?? '', slideCount);
    slides = parsed.slides;
    errors = parsed.errors;
  }
  if (errors.length > 0) return { slides: [], errors };
  if (!deck.includeHidden && deck.hidden && deck.hidden.length > 0) {
    const hidden = new Set(deck.hidden);
    slides = slides.filter((slide) => !hidden.has(slide));
  }
  return { slides, errors };
}
