import {
  makeSlideShape,
  type SlideDeck,
  type SlideShape,
} from '@dockflow/plugin-slide/functions/slide-model';
import { classifyMediaSource } from './classify-media-source';

export function makeMediaShape(
  mode: 'video' | 'audio' | 'cameo' | 'gif',
  source: string,
  deck: SlideDeck,
  name = '',
): SlideShape {
  const cls = source ? classifyMediaSource(source) : null;
  const kind = mode === 'gif' ? 'image' : mode;
  return makeSlideShape({
    kind,
    name:
      name ||
      (mode === 'cameo' ? 'Cameo' : mode === 'gif' ? 'GIF' : mode === 'audio' ? 'Audio' : 'Video'),
    x: deck.widthIn / 2 - 3,
    y: deck.heightIn / 2 - (mode === 'audio' ? 0.5 : 1.7),
    w: 6,
    h: mode === 'audio' ? 1 : 3.4,
    text: mode === 'cameo' ? 'Camera' : '',
    imageDataUrl: mode === 'gif' && source.startsWith('data:') ? source : undefined,
    mediaSource: mode === 'gif' ? '' : cls?.embedUrl || source,
    mediaKind: mode === 'cameo' ? 'cameo' : source.startsWith('data:') ? 'embedded' : 'online',
    altText: '',
  });
}
