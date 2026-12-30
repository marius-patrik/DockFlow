import {
  newSlideId,
  type SlideDeck,
  type SlideGuide,
} from '@dockflow/plugin-slide/functions/slide-model';
import { normalizeViewSettings } from './normalize-view-settings';
import { setViewSettings } from './set-view-settings';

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
