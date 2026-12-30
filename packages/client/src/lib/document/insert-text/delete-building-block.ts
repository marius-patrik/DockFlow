import type { BuildingBlock } from './building-block-types';

export function deleteBuildingBlock(blocks: BuildingBlock[], id: string): BuildingBlock[] {
  return blocks.filter((item) => item.id !== id || item.builtIn);
}
