import type { Slide, SlideLayoutDef, SlideMaster, SlidePlaceholder } from '../slide-model';

/** Re-apply layout placeholder geometry + master text styles to a slide,
 * preserving every shape's content. */
export function propagateLayoutToSlide(
  slide: Slide,
  master: SlideMaster,
  layout: SlideLayoutDef | undefined,
): Slide {
  if (!layout) return slide;
  const queues = new Map<string, SlidePlaceholder[]>();
  for (const p of layout.placeholders) {
    const key =
      p.type === 'title' ? 'title' : p.type === 'body' || p.type === 'text' ? 'body' : 'content';
    queues.set(key, [...(queues.get(key) ?? []), p]);
  }
  const take = (role: string) => queues.get(role)?.shift();
  return {
    ...slide,
    layout: layout.builtIn ?? slide.layout,
    layoutId: layout.id,
    hideBackgroundGraphics: layout.hideBackgroundGraphics || slide.hideBackgroundGraphics,
    shapes: slide.shapes.map((shape) => {
      if (shape.role === 'none') return shape;
      const placeholder = take(shape.role);
      const style = shape.role === 'title' ? master.titleStyle : master.bodyStyles[0];
      return {
        ...shape,
        ...(placeholder
          ? {
              x: placeholder.x,
              y: placeholder.y,
              w: placeholder.w,
              h: placeholder.h,
              align: placeholder.align,
            }
          : {}),
        ...(style
          ? {
              fontFamily: style.fontFamily,
              color: slide.layout === 'section' && shape.role === 'title' ? '#ffffff' : style.color,
              bold: shape.role === 'title' ? style.bold : shape.bold,
            }
          : {}),
      };
    }),
  };
}
