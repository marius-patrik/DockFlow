import type { BuildingBlock } from './building-block-types';
import { normalizeBuildingBlock } from './normalize-building-block';

export function upsertBuildingBlock(
  blocks: BuildingBlock[],
  entry: BuildingBlock,
): BuildingBlock[] {
  const next = normalizeBuildingBlock({ ...entry, builtIn: false });
  const existing = blocks.findIndex((item) => item.id === next.id && !item.builtIn);
  if (existing >= 0) {
    return blocks.map((item, index) => (index === existing ? next : item));
  }
  let id = next.id;
  let suffix = 2;
  while (blocks.some((item) => item.id === id)) {
    id = `${next.id}-${suffix}`;
    suffix += 1;
  }
  return [...blocks, { ...next, id }];
}
