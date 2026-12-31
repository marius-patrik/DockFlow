import { foldText } from '@dockflow/lib/slide/slide-illustrations/fold-text';
import { normaliseLink } from '@dockflow/lib/slide/slide-illustrations/normalise-link';
import type { LinkResolution } from '@dockflow/lib/slide/slide-illustrations/part-02';
import type { SlideDeck, SlideShape } from '@dockflow/lib/slide/slide-model';

export function resolveLink(deck: SlideDeck, shape: SlideShape, fromIndex = 0): LinkResolution {
  const kind = shape.linkKind;
  const target = shape.linkTarget.trim();
  if (kind === 'none' && shape.hyperlink) {
    const verdict = normaliseLink('web', shape.hyperlink);
    return verdict.ok
      ? { action: 'url', href: verdict.href }
      : { action: 'none', reason: verdict.reason };
  }
  const verdict = normaliseLink(kind, target);
  if (!verdict.ok) return { action: 'none', reason: verdict.reason };
  switch (kind) {
    case 'web':
    case 'email':
      return { action: 'url', href: verdict.href };
    case 'file':
      return { action: 'file', path: target };
    case 'newDocument':
      return { action: 'newDocument', name: target };
    case 'slide':
    case 'zoomSlide': {
      const idx = deck.slides.findIndex((s) => s.id === target);
      return idx >= 0
        ? {
            action: 'slide',
            slideIndex: idx,
            ...(kind === 'zoomSlide' ? { returnTo: fromIndex } : {}),
          }
        : { action: 'none', reason: 'Target slide no longer exists.' };
    }
    case 'bookmark': {
      const idx = deck.slides.findIndex((s) => foldText(s.bookmark) === foldText(target) && target);
      return idx >= 0
        ? { action: 'slide', slideIndex: idx }
        : { action: 'none', reason: `No slide bookmarked “${target}”.` };
    }
    case 'customShow': {
      const show = deck.customShows.find((c) => foldText(c.name) === foldText(target));
      if (!show) return { action: 'none', reason: `No custom show named “${target}”.` };
      const indexes = show.slideIds
        .map((id) => deck.slides.findIndex((s) => s.id === id))
        .filter((i) => i >= 0);
      return indexes.length
        ? { action: 'customShow', name: show.name, slideIndexes: indexes }
        : { action: 'none', reason: 'Custom show has no existing slides.' };
    }
    case 'zoomSection': {
      const idx = deck.slides.findIndex((s) => foldText(s.section) === foldText(target) && target);
      return idx >= 0
        ? { action: 'slide', slideIndex: idx, returnTo: fromIndex }
        : { action: 'none', reason: `No section named “${target}”.` };
    }
    case 'zoomSummary': {
      const sections = [...new Set(deck.slides.map((s) => s.section).filter(Boolean))];
      const indexes = sections
        .map((name) => deck.slides.findIndex((s) => s.section === name))
        .filter((i) => i >= 0);
      return indexes.length
        ? { action: 'customShow', name: 'Summary Zoom', slideIndexes: indexes }
        : { action: 'none', reason: 'Name slide sections first (Slide section field).' };
    }
    default:
      return { action: 'none', reason: 'No link set.' };
  }
}
