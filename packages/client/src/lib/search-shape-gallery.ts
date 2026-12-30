import { SHAPE_GALLERY } from '@dockflow/plugin-slide/functions/slide-drawing';
import type { GalleryShape } from '@dockflow/plugin-slide/functions/slide-shape-gallery-basic';

export function searchShapeGallery(query: string): GalleryShape[] {
  const needle = query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!needle) return SHAPE_GALLERY;
  const terms = needle.split(/\s+/);
  return SHAPE_GALLERY.filter((s) => {
    const haystack = `${s.label} ${s.preset} ${s.category}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
