import { normalizeDocumentShape } from '../normalize-document-shape';
import type { DocumentShape } from '../shapes';
import { normalizeSmartArt } from './normalize-smart-art';
import { smartArtGeometry } from './smart-art-geometry';
import {
  type DocumentSmartArt,
  SMARTART_COLOUR_SCHEMES,
  type SmartArtNodeShape,
} from './smartart-model';

/** Convert to shapes: one DocumentShape per text node at its geometry. */
export function smartArtToShapes(input: DocumentSmartArt): DocumentShape[] {
  const graphic = normalizeSmartArt(input);
  const geometry = smartArtGeometry(graphic);
  const scheme =
    SMARTART_COLOUR_SCHEMES.find((entry) => entry.id === graphic.colourSchemeId) ??
    SMARTART_COLOUR_SCHEMES[0]!;
  const shapeIds: Record<SmartArtNodeShape, string> = {
    rounded: 'rounded-rectangle',
    rect: 'rectangle',
    chevron: 'chevron',
    circle: 'oval',
    trapezoid: 'pentagon-arrow',
    segment: 'pentagon-arrow',
  };
  return geometry.nodes
    .filter((entry) => !entry.icon)
    .map((entry) => {
      const palette = scheme.colours[entry.itemIndex % scheme.colours.length]!;
      return normalizeDocumentShape({
        kind: 'shape',
        shapeId: shapeIds[entry.shape],
        text: graphic.items[entry.itemIndex]!.text,
        widthCm: (entry.w / geometry.width) * graphic.widthCm,
        heightCm: (entry.h / geometry.height) * graphic.heightCm,
        fill: palette.fill,
        fillKind: 'solid',
        outline: palette.outline,
        outlineWidthPt: 1,
      });
    });
}
