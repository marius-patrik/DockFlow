import type { BuildingBlock, BuildingBlockCategory } from './building-block-types';
import { fold } from './fold';
import { normalizeBuildingBlock } from './normalize-building-block';

export function searchBuildingBlocks(
  blocks: BuildingBlock[],
  query = '',
  category: BuildingBlockCategory | 'all' = 'all',
): BuildingBlock[] {
  const needle = fold(query.trim());
  return blocks
    .map(normalizeBuildingBlock)
    .filter((item) => category === 'all' || item.category === category)
    .filter(
      (item) =>
        !needle ||
        fold(`${item.name} ${item.description} ${item.content} ${item.category}`).includes(needle),
    )
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}
