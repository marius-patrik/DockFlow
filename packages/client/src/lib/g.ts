import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { type GalleryShape, type ShapeCategory } from '@dockflow/plugin-slide/functions/slide-shape-gallery-basic';

export function g(
  preset: string,
  label: string,
  category: ShapeCategory,
  clip?: string,
  kind: SlideShape['kind'] = 'rect',
): GalleryShape {
  return omitUndefined({ preset, label, category, kind, clip });
}
