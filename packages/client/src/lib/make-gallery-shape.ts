import { SLIDE_FONT_SIZE } from '@dockflow/plugin-slide/functions/slide-font';
import {
  makeSlideShape,
  type SlideShape,
  type SlideTheme,
} from '@dockflow/plugin-slide/functions/slide-model';
import { galleryShape } from './gallery-shape';

export function makeGalleryShape(preset: string, theme: SlideTheme): SlideShape {
  const entry = galleryShape(preset);
  const isLine = entry?.kind === 'line';
  return makeSlideShape({
    kind: entry?.kind ?? 'rect',
    geometry: preset,
    name: entry?.label ?? preset,
    x: 4.5,
    y: 2.8,
    w: 2.5,
    h: isLine ? 0.05 : 1.6,
    fontSize: SLIDE_FONT_SIZE.body,
    color: '#ffffff',
    fontFamily: theme.bodyFont,
    fill: isLine ? 'transparent' : theme.accent,
    fillType: 'solid',
    gradientFrom: theme.accent,
    lineColor: isLine ? theme.accent : 'transparent',
    arrowEnd: preset === 'straightConnector1' ? 'arrow' : 'none',
    align: 'center',
    valign: 'middle',
  });
}
