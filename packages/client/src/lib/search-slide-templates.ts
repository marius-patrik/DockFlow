import {
  SLIDE_TEMPLATES,
  type SlideTemplate,
} from '@dockflow/plugin-slide/functions/slide-templates';

export function searchSlideTemplates(query = ''): SlideTemplate[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return SLIDE_TEMPLATES;
  return SLIDE_TEMPLATES.filter((t) =>
    `${t.label} ${t.category} ${t.description}`.toLowerCase().includes(needle),
  );
}
