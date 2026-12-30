import { parseCssColor } from '@dockflow/lib/color/parse-css-color';
import { rgbaToHex } from '@dockflow/lib/color/rgba-to-hex';
import { grayscaleHex } from '../grayscale-hex';
import { hexToCmyk } from '../hex-to-cmyk';
import { invertHex } from '../invert-hex';
import { mapDocumentColors } from '../map-document-colors';
import type { Paint, VectorDocument } from '../model';
import { paintBaseColor } from '../paint-base-color';
import { saturateHex } from '../saturate-hex';
import { blendNodes } from './blend-nodes';
import { clamp } from './clamp';
import { colorValues } from './color-values';
import { defineColor } from './define-color';
import type { EditColorsOp } from './edit-colors-op';
import { mapNodePaints } from './map-node-paints';

export function editColors(doc: VectorDocument, edit: EditColorsOp): VectorDocument {
  switch (edit.op) {
    case 'adjust-balance':
      return mapDocumentColors(doc, (color) => {
        const rgba = parseCssColor(color) ?? { r: 0, g: 0, b: 0, a: 1 };
        return rgbaToHex({
          r: clamp(rgba.r + edit.red, 0, 255),
          g: clamp(rgba.g + edit.green, 0, 255),
          b: clamp(rgba.b + edit.blue, 0, 255),
          a: rgba.a,
        });
      });
    case 'blend-front-to-back':
      return blendNodes(doc, 'stack');
    case 'blend-horizontal':
      return blendNodes(doc, 'x');
    case 'blend-vertical':
      return blendNodes(doc, 'y');
    case 'convert-cmyk':
      return mapDocumentColors(doc, (c) => defineColor('cmyk', colorValues(c, 'cmyk')));
    case 'convert-rgb':
      return mapDocumentColors(doc, (c) => defineColor('rgb', colorValues(c, 'rgb')));
    case 'convert-grayscale':
      return mapDocumentColors(doc, grayscaleHex);
    case 'invert':
      return mapDocumentColors(doc, invertHex);
    case 'saturate':
      return mapDocumentColors(doc, (c) => saturateHex(c, edit.amount));
    case 'overprint-black': {
      const threshold = clamp(edit.threshold, 0, 100);
      const isBlack = (paint: Paint) => {
        const base = paintBaseColor(paint, doc.swatches);
        return base ? hexToCmyk(base).k >= threshold : false;
      };
      return {
        ...doc,
        nodes: mapNodePaints(
          doc.nodes,
          (paint) => paint,
          (appearance) => ({
            ...appearance,
            items: appearance.items.map((item) =>
              isBlack(item.paint) ? { ...item, overprint: true } : item,
            ),
          }),
        ),
      };
    }
  }
}
