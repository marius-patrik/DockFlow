import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type { SlideShape } from './slide-model';
import type { GalleryShape, ShapeCategory } from './slide-shape-gallery-basic';

export function g(
  preset: string,
  label: string,
  category: ShapeCategory,
  clip?: string,
  kind: SlideShape['kind'] = 'rect',
): GalleryShape {
  return omitUndefined({ preset, label, category, kind, clip });
}
