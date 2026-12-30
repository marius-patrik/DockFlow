import { BUILDING_BLOCK_CATEGORIES, type BuildingBlock } from './building-block-types';
import { pick } from './pick';
import { slugId } from './slug-id';
import { text } from './text';

export function normalizeBuildingBlock(value: unknown): BuildingBlock {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const name = text(raw.name, 'Quick Part', 120).trim() || 'Quick Part';
  return {
    id: slugId(raw.id, slugId(name, 'quick-part')),
    name,
    category: pick(raw.category, BUILDING_BLOCK_CATEGORIES, 'autotext'),
    description: text(raw.description, '', 300),
    content: text(raw.content, '', 20_000),
    builtIn: raw.builtIn === true,
  };
}
