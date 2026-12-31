import { SLIDE_FONT_SIZE } from '@dockflow/lib/slide/slide-font';
import { makeSlideShape, type SlideDeck, type SlideShape } from '@dockflow/lib/slide/slide-model';

export function makeZoomShape(
  kind: 'zoomSlide' | 'zoomSection' | 'zoomSummary',
  target: string,
  label: string,
  deck: SlideDeck,
): SlideShape {
  return makeSlideShape({
    kind: 'rect',
    geometry: 'roundRect',
    name: `Zoom: ${label}`,
    text: label,
    fontSize: SLIDE_FONT_SIZE.body,
    bold: true,
    color: '#ffffff',
    fill: deck.theme.accent,
    align: 'center',
    valign: 'middle',
    linkKind: kind,
    linkTarget: target,
    screenTip: `Zoom to ${label}`,
    x: deck.widthIn / 2 - 1.25,
    y: deck.heightIn / 2 - 0.45,
    w: 2.5,
    h: 0.9,
  });
}
