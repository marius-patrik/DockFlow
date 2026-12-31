import { buildCoverPage } from '@dockflow/lib/document/build-cover-page';
import { coverPageRange } from '@dockflow/lib/document/cover-page-range';
import { coverPropertiesFromBlocks } from '@dockflow/lib/document/cover-properties-from-blocks';
import type { CoverBlock, CoverProperties } from '@dockflow/lib/document/insert-pages';

/**
 * Rewrite cover field text in place (Word building-block property
 * update): template, alignment and formatting attrs are kept; fields
 * that gain/lose a value are rebuilt from the template so order and
 * spacing stay correct.
 */
export function applyCoverProperties(
  blocks: CoverBlock[],
  properties: CoverProperties,
): CoverBlock[] {
  const current = coverPropertiesFromBlocks(blocks, properties.date);
  if (!current) return blocks;
  const range = coverPageRange(blocks);
  if (!range) return blocks;
  return [...buildCoverPage(current.templateId, properties), ...blocks.slice(range.end)];
}
