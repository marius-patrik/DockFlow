import type { BuildingBlock, BuildingBlockContext } from './building-block-types';
import { normalizeBuildingBlock } from './normalize-building-block';
import { resolveField } from './resolve-field';

export function resolveBuildingBlock(
  entry: BuildingBlock,
  context: BuildingBlockContext = {},
): string {
  const item = normalizeBuildingBlock(entry);
  if (item.category === 'document-property' || item.category === 'field') {
    return resolveField(item.content, context);
  }
  return item.content
    .replaceAll('{title}', context.title ?? '')
    .replaceAll('{author}', context.author ?? '')
    .replaceAll('{page}', String(context.page ?? 1))
    .replaceAll('{pages}', String(context.totalPages ?? 1))
    .replaceAll('{date}', resolveField('date', context));
}
