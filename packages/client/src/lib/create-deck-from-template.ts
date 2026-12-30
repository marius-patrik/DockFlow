import { createSlideFromLayout } from './create-slide-from-layout';
import { SLIDE_THEMES } from '@dockflow/plugin-slide/functions/slide-layouts';
import { type SlideDeck, slideDeckSchema } from '@dockflow/plugin-slide/functions/slide-model';
import { SLIDE_TEMPLATES } from '@dockflow/plugin-slide/functions/slide-templates';

export function createDeckFromTemplate(templateId: string): SlideDeck {
  const template = SLIDE_TEMPLATES.find((t) => t.id === templateId);
  if (!template) throw new Error(`Unknown slide template: ${templateId}`);
  const theme = SLIDE_THEMES.find((t) => t.name === template.themeName) ?? SLIDE_THEMES[0]!;
  const base = { widthIn: 13.333, heightIn: 7.5, theme };
  const slides = template.slides.map((spec) => {
    const slide = createSlideFromLayout(spec.layout, base);
    let bodyUsed = false;
    return {
      ...slide,
      shapes: slide.shapes.map((shape) => {
        if (shape.role === 'title') return { ...shape, text: spec.title };
        if (shape.role === 'body' && spec.body && !bodyUsed) {
          bodyUsed = true;
          return { ...shape, text: spec.body };
        }
        return shape;
      }),
    };
  });
  return slideDeckSchema.parse({ title: template.label, theme, slides });
}
