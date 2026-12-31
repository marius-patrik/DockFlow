import type { SlideDeck, SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { applyWordArt } from './apply-word-art';
import { makeTextBox } from './make-text-box';

export function makeWordArtShape(styleId: string, deck: SlideDeck): SlideShape {
  const base = makeTextBox(false, deck);
  return applyWordArt({ ...base, name: 'WordArt', text: 'Your text here', w: 6, h: 1.4 }, styleId);
}
