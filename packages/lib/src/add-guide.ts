import { normalizeViewSettings } from '@dockflow/lib/normalize-view-settings';
import { setViewSettings } from '@dockflow/lib/set-view-settings';
import { newSlideId, type SlideDeck, type SlideGuide } from '@dockflow/lib/slide/slide-model';

/* ---------------- Guides, grid, snap (§11.3) ---------------- */

export function addGuide(
  deck: SlideDeck,
  orientation: SlideGuide['orientation'],
  positionIn: number,
  color = '#ff0000',
): SlideDeck {
  const s = normalizeViewSettings(deck.viewSettings);
  const guide: SlideGuide = { id: newSlideId(), orientation, positionIn, color };
  return setViewSettings(deck, { guides: [...s.guides, guide], showGuides: true });
}
