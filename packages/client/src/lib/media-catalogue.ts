import {
  AUDIO_FORMATS,
  STOCK_VIDEO_CATEGORIES,
  VIDEO_FORMATS,
} from '@dockflow/plugin-slide/functions/slide-media';

export function mediaCatalogue() {
  return {
    videoFormats: VIDEO_FORMATS,
    audioFormats: AUDIO_FORMATS,
    stockCategories: STOCK_VIDEO_CATEGORIES,
    startModes: ['onClick', 'automatically', 'inClickSequence'],
    cameoShapes: ['rect', 'rounded', 'oval', 'circle'],
    cameoEffects: ['none', 'blurBackground', 'softEdges', 'grayscale'],
  };
}
