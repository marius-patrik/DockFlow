import type { SlideDeck, SlideShape } from '../slide-model';
import { ensureMasters } from './ensure-masters';

/** Apply master default style to a newly inserted shape. */
export function withDefaultStyle(deck: SlideDeck, masterId: string, shape: SlideShape): SlideShape {
  const master = ensureMasters(deck).masters.find((m) => m.id === masterId);
  if (!master) return shape;
  const style =
    shape.kind === 'text'
      ? master.defaultTextStyle
      : shape.kind === 'line' || shape.kind === 'arrow'
        ? master.defaultLineStyle
        : master.defaultShapeStyle;
  return {
    ...shape,
    fontFamily: style.fontFamily,
    color: style.color,
    bold: shape.kind === 'text' ? style.bold : shape.bold,
    fill: shape.kind === 'text' ? shape.fill : style.fill,
    lineColor: style.lineColor,
    lineWidth: style.lineWidth,
  };
}
