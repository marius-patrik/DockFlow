import type { TemplateCard } from './project-home';
import { fold } from './project-home-fold';
import { BUILTIN_TEMPLATES, type ProjectTemplate } from './project-templates';
import { templatePreview } from './template-preview';

function toCard(template: ProjectTemplate, source: TemplateCard['source']): TemplateCard {
  return {
    template,
    source,
    areaMm2: Math.round(template.board.widthMm * template.board.heightMm),
    aspectRatio:
      Math.round((template.board.widthMm / Math.max(template.board.heightMm, 0.01)) * 100) / 100,
    preview: templatePreview(template),
  };
}

export function templateGallery(
  options: {
    query?: string | undefined;
    category?: string | undefined;
    userTemplates?: ProjectTemplate[] | undefined;
  } = {},
): {
  cards: TemplateCard[];
  categories: Array<{ category: string; count: number }>;
} {
  const all = [
    ...BUILTIN_TEMPLATES.map((template) => toCard(template, 'builtin')),
    ...(options.userTemplates ?? []).map((template) => toCard(template, 'user')),
  ];
  const categories: Array<{ category: string; count: number }> = [];
  for (const card of all) {
    const found = categories.find((entry) => entry.category === card.template.category);
    if (found) found.count += 1;
    else categories.push({ category: card.template.category, count: 1 });
  }
  const needle = fold((options.query ?? '').trim());
  const cards = all.filter((card) => {
    if (options.category && card.template.category !== options.category) return false;
    if (!needle) return true;
    return fold(
      `${card.template.name} ${card.template.category} ${card.template.description}`,
    ).includes(needle);
  });
  return { cards, categories };
}
