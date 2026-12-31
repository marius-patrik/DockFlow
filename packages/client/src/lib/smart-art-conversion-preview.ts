import { smartArtLayout } from '@dockflow/plugin-slide/functions/slide-illustrations';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import type {
  ConvertToSmartArtOptions,
  SmartArtConversionPreview,
} from '@dockflow/plugin-slide/functions/slide-paragraph';
import { canConvertToSmartArt } from './can-convert-to-smart-art';
import { sourceParagraphs } from './slide-paragraph-source-paragraphs';
import { suggestSmartArtLayout } from './suggest-smart-art-layout';

export function smartArtConversionPreview(
  shape: SlideShape,
  options: ConvertToSmartArtOptions = {},
): SmartArtConversionPreview | null {
  if (!canConvertToSmartArt(shape)) return null;
  const grouping = options.grouping ?? 'grouped';
  const layoutId = smartArtLayout(options.layoutId ?? '')?.id ?? suggestSmartArtLayout(shape);
  const maxItems = Math.min(12, Math.max(1, Math.round(options.maxItems ?? 12)));
  const paragraphs = sourceParagraphs(shape);
  const items: string[] = [];
  const levels: number[] = [];
  let skippedLines = 0;
  for (const paragraph of paragraphs) {
    if (grouping === 'topOnly' && paragraph.level > 0) {
      skippedLines += 1;
    } else if (grouping === 'grouped' && paragraph.level > 0 && items.length > 0) {
      items[items.length - 1] += `\n${'  '.repeat(paragraph.level)}${paragraph.text}`;
    } else {
      items.push(paragraph.text);
      levels.push(paragraph.level);
    }
  }
  let overflowMerged = 0;
  while (items.length > maxItems) {
    const extra = items.pop() ?? '';
    const extraLevel = levels.pop() ?? 0;
    items[items.length - 1] += `\n${'  '.repeat(extraLevel)}${extra.replaceAll('\n', '\n  ')}`;
    overflowMerged += 1;
  }
  return {
    layoutId,
    grouping,
    items: items.map((item) => item.slice(0, 2_000)),
    levels,
    sourceLines: paragraphs.length,
    overflowMerged,
    skippedLines,
  };
}
