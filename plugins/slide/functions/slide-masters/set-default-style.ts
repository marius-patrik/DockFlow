import type { SlideDeck, SlideShape } from '../slide-model';
import { mapMaster } from './map-master';

/** Set-as-default from a shape; kind picks text/shape/line slot. */
export function setDefaultStyle(
  deck: SlideDeck,
  masterId: string,
  kind: 'text' | 'shape' | 'line',
  shape: SlideShape,
): SlideDeck {
  const style = {
    fontFamily: shape.fontFamily,
    fontSize: shape.fontSize,
    color: shape.color,
    bold: shape.bold,
    fill: shape.fill,
    lineColor: shape.lineColor,
    lineWidth: shape.lineWidth,
  };
  return mapMaster(deck, masterId, (master) => ({
    ...master,
    ...(kind === 'text'
      ? { defaultTextStyle: style }
      : kind === 'shape'
        ? { defaultShapeStyle: style }
        : { defaultLineStyle: style }),
  }));
}
