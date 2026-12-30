import { SHAPE_GALLERY } from '@dockflow/plugin-slide/functions/slide-drawing';
import type { GalleryShape } from '@dockflow/plugin-slide/functions/slide-shape-gallery-basic';

export function galleryShape(preset: string): GalleryShape | undefined {
  return SHAPE_GALLERY.find((s) => s.preset === preset);
}
