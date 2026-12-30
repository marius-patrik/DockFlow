import { DESIGN_THEMES, type DesignIdea } from '@dockflow/plugin-slide/functions/slide-design';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/** Deterministic content-aware Design Ideas (rule-based, no fake AI). */
export function designIdeas(deck: SlideDeck, slideIndex: number, seed = 0): DesignIdea[] {
  const slide = (deck.slides[slideIndex] ?? deck.slides[0])!;
  const ideas: DesignIdea[] = [];
  const title = slide.shapes.find((s) => s.role === 'title')?.text.trim() ?? '';
  const bodyLines = slide.shapes
    .filter((s) => s.role === 'body')
    .flatMap((s) => s.text.split('\n').filter(Boolean));
  const hasPicture = slide.shapes.some((s) => s.kind === 'image' || s.kind === 'video');
  if (slideIndex === 0)
    ideas.push({
      id: 'title-layout',
      kind: 'layout',
      title: 'Title slide layout',
      detail: 'Centre the opening title with a subtitle.',
      layout: 'title',
    });
  if (title && bodyLines.length === 0 && slideIndex > 0)
    ideas.push({
      id: 'section-layout',
      kind: 'layout',
      title: 'Section header',
      detail: 'A title-only slide reads as a section break.',
      layout: 'section',
    });
  if (bodyLines.length >= 6)
    ideas.push({
      id: 'two-content',
      kind: 'layout',
      title: 'Split into two columns',
      detail: `${bodyLines.length} lines — two content areas balance the slide.`,
      layout: 'two-content',
    });
  if (hasPicture)
    ideas.push({
      id: 'picture-caption',
      kind: 'layout',
      title: 'Picture with caption',
      detail: 'Give the picture a caption area.',
      layout: 'picture-caption',
    });
  if (slideIndex === deck.slides.length - 1 && deck.slides.length > 1)
    ideas.push({
      id: 'closing-section',
      kind: 'layout',
      title: 'Closing slide',
      detail: 'End on a section-style thank-you slide.',
      layout: 'section',
    });
  for (const theme of DESIGN_THEMES.filter((t) => t.name !== deck.theme.name).slice(0, 3))
    ideas.push({
      id: `theme-${theme.name}`,
      kind: 'theme',
      title: `${theme.name} theme`,
      detail: `${theme.headingFont} headings on ${theme.background}.`,
      themeName: theme.name,
    });
  ideas.push(
    {
      id: 'bg-accent-gradient',
      kind: 'background',
      title: 'Accent gradient background',
      detail: 'Gradient from the theme accent into the background.',
      backgroundStyleId: 'accent-gradient',
    },
    {
      id: 'variant-vivid',
      kind: 'variant',
      title: 'Vivid colour variant',
      detail: 'Stronger accent colours across the deck.',
      colorVariantId: 'vivid',
    },
  );
  const visible = ideas.filter((idea) => !deck.designIdeasDismissed.includes(idea.id));
  if (!visible.length) return [];
  const rotate = ((seed % visible.length) + visible.length) % visible.length;
  return [...visible.slice(rotate), ...visible.slice(0, rotate)];
}
