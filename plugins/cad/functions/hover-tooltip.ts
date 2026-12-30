import type { CadHoverEntity } from './viewport-interaction';

export function hoverTooltip(entity: CadHoverEntity): {
  title: string;
  lines: string[];
  preHighlightId: string;
} {
  const title = entity.name?.trim() || entity.id;
  const lines = [`${entity.kind}: ${title}`];
  if (entity.featureName || entity.featureId) {
    lines.push(`feature: ${entity.featureName ?? entity.featureId}`);
  }
  return { title, lines, preHighlightId: entity.id };
}
