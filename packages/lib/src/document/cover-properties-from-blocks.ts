import { coverPageRange } from '@dockflow/lib/document/cover-page-range';
import { coverTemplate } from '@dockflow/lib/document/cover-template';
import {
  COVER_TEMPLATES,
  type CoverBlock,
  type CoverProperties,
  type CoverTemplateId,
} from '@dockflow/lib/document/insert-pages';
import { normalizeCoverProperties } from '@dockflow/lib/document/normalize-cover-properties';

function blockText(block: CoverBlock): string {
  return (block.content ?? []).map((child) => child.text ?? '').join('');
}

/** Read current building-block values back from an existing cover. */
export function coverPropertiesFromBlocks(
  blocks: CoverBlock[],
  fallbackDate: string,
): { templateId: CoverTemplateId; properties: CoverProperties } | null {
  const range = coverPageRange(blocks);
  if (!range) return null;
  const values: Partial<CoverProperties> = {};
  let templateId: CoverTemplateId = COVER_TEMPLATES[0]!.id;
  for (const block of blocks.slice(range.start, range.end)) {
    const field = block.attrs?.coverField;
    if (typeof block.attrs?.coverTemplate === 'string') {
      templateId = coverTemplate(block.attrs.coverTemplate).id;
    }
    if (
      field === 'title' ||
      field === 'subtitle' ||
      field === 'author' ||
      field === 'date' ||
      field === 'company'
    ) {
      values[field] = blockText(block);
    }
  }
  return { templateId, properties: normalizeCoverProperties(values, fallbackDate) };
}
