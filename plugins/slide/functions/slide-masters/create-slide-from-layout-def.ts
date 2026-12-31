import {
  makeSlideShape,
  newSlideId,
  type Slide,
  type SlideDeck,
  type SlideShape,
  slideSchema,
} from '../slide-model';
import { ensureMasters } from './ensure-masters';
import { masterGraphicShapes } from './master-graphic-shapes';
import { PLACEHOLDER_TYPES } from './part-01';

/** Fresh slide from a layout definition (built-in or custom). */
export function createSlideFromLayoutDef(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
): Slide {
  const withMasters = ensureMasters(deck);
  const master = (withMasters.masters.find((m) => m.id === masterId) ?? withMasters.masters[0])!;
  const layout = (master.layouts.find((l) => l.id === layoutId) ?? master.layouts[0])!;
  const sx = withMasters.widthIn / 13.333;
  const sy = withMasters.heightIn / 7.5;
  const shapes: SlideShape[] = layout.placeholders.map((p) => {
    const role =
      p.type === 'title' ? 'title' : p.type === 'body' || p.type === 'text' ? 'body' : 'content';
    const style = role === 'title' ? master.titleStyle : master.bodyStyles[0];
    return makeSlideShape({
      kind: role === 'content' ? 'rect' : 'text',
      role,
      name: `${PLACEHOLDER_TYPES.find((t) => t.id === p.type)?.label ?? p.type} placeholder`,
      x: p.x * sx,
      y: p.y * sy,
      w: p.w * sx,
      h: p.h * sy,
      text: p.prompt,
      fontSize: p.fontSize,
      align: p.align,
      valign: role === 'content' ? 'middle' : 'top',
      bold: role === 'title',
      color: role === 'content' ? '#6b7280' : (style?.color ?? master.theme.text),
      fontFamily: style?.fontFamily ?? master.theme.bodyFont,
      fill: role === 'content' ? '#e5e7eb' : 'transparent',
    });
  });
  return slideSchema.parse({
    id: newSlideId(),
    background: master.theme.background,
    backgroundFill: master.backgroundFill,
    layout: layout.builtIn ?? 'title-content',
    masterId: master.id,
    layoutId: layout.id,
    hideBackgroundGraphics: layout.hideBackgroundGraphics,
    shapes: [...masterGraphicShapes(master), ...shapes],
  });
}
