import type { ResolvedHeaderFooter } from '@dockflow/plugin-slide/functions/slide-comments-text';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { formatFieldDate } from './format-field-date';

/** What shows on a slide; empty strings render nothing. Title slide is
 * index 0 when don't-show-on-title is set. */
export function resolveHeaderFooter(
  deck: SlideDeck,
  slideIndex: number,
  now = new Date(),
): ResolvedHeaderFooter {
  const hf = deck.headerFooter;
  const suppressed = hf.dontShowOnTitle && slideIndex === 0;
  if (suppressed) return { dateText: '', footerText: '', slideNumberText: '' };
  return {
    dateText: hf.slideDateTime
      ? hf.slideDateAutoUpdate
        ? formatFieldDate(now, hf.slideDateFormat, hf.slideDateLanguage, 'gregory')
        : hf.slideDateFixedText
      : '',
    footerText: hf.slideFooter ? hf.slideFooterText : '',
    slideNumberText: hf.slideNumber ? String(slideIndex + 1) : '',
  };
}
