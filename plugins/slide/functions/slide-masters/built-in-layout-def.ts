import { createSlideFromLayout } from '../create-slide-from-layout';
import { SLIDE_LAYOUTS } from '../slide-layouts';
import {
  newSlideId,
  type SlideLayout,
  type SlideLayoutDef,
  type SlideTheme,
  slideLayoutDefSchema,
} from '../slide-model';

/** Placeholder definitions mirroring a built-in layout's geometry. */
export function builtInLayoutDef(layout: SlideLayout, theme: SlideTheme): SlideLayoutDef {
  const slide = createSlideFromLayout(layout, { widthIn: 13.333, heightIn: 7.5, theme });
  const label = SLIDE_LAYOUTS.find((l) => l.id === layout)?.label ?? layout;
  return slideLayoutDefSchema.parse({
    id: `layout-${layout}`,
    name: label,
    builtIn: layout,
    placeholders: slide.shapes
      .filter((s) => s.role !== 'none')
      .map((s) => ({
        id: newSlideId(),
        type:
          s.role === 'title'
            ? 'title'
            : s.role === 'body'
              ? 'body'
              : layout === 'picture-caption'
                ? 'picture'
                : 'content',
        prompt: s.text,
        x: s.x,
        y: s.y,
        w: s.w,
        h: s.h,
        fontSize: s.fontSize,
        align: s.align,
      })),
  });
}
