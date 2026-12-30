import type { BuildingBlock, BuildingBlockCategory } from './building-block-types';

export const block = (
  id: string,
  name: string,
  category: BuildingBlockCategory,
  content: string,
  description = '',
): BuildingBlock => ({ id, name, category, content, description, builtIn: true });
