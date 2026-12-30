import { smartArtLayout } from '@dockflow/plugin-slide/functions/slide-illustrations';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import type { ConvertToSmartArtOptions } from '@dockflow/plugin-slide/functions/slide-paragraph';
import { smartArtConversionPreview } from './smart-art-conversion-preview';

/** In-place patch turning the shape into a SmartArt graphic; null when
 * the shape carries no convertible text. Geometry, id, animations and
 * the source text/list format stay on the shape untouched. */
export function convertParagraphsToSmartArt(
  shape: SlideShape,
  options: ConvertToSmartArtOptions = {},
): Partial<SlideShape> | null {
  const preview = smartArtConversionPreview(shape, options);
  if (!preview) return null;
  const layout = smartArtLayout(preview.layoutId);
  return {
    kind: 'smartart',
    smartArtLayout: preview.layoutId,
    smartArtItems: preview.items,
    smartArtItemLevels: preview.levels,
    name: shape.name || `SmartArt: ${layout?.title ?? preview.layoutId}`,
    altText: shape.altText || preview.items.join(', ').slice(0, 1_000),
    fill: 'transparent',
    lineColor: 'transparent',
  };
}
