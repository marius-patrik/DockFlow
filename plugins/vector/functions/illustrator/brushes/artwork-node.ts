import {
  type AppearanceItem,
  type BrushArtwork,
  type BrushDef,
  newId,
  type Subpath,
  type VectorDocument,
  type VectorNode,
} from '../model';
import { paintBaseColor } from '../paint-base-color';
import { colorizeAppearance } from './colorize-appearance';

export function artworkNode(
  artwork: BrushArtwork,
  subpaths: Subpath[],
  brush: BrushDef,
  item: AppearanceItem,
  doc: VectorDocument,
  name: string,
): VectorNode {
  const strokeColor = paintBaseColor(item.paint, doc.swatches);
  const appearance = colorizeAppearance(artwork.appearance, brush, strokeColor, doc.swatches);
  return {
    kind: 'path',
    id: newId('brush-art'),
    name,
    subpaths,
    appearance: {
      ...appearance,
      opacity: appearance.opacity * item.opacity,
      blendMode: item.blendMode,
    },
    visible: true,
    locked: false,
  };
}
