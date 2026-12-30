import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Inverse: SmartArt nodes back to paragraphs. Grouped sub-level lines
 * (indented two spaces per level) expand to their own paragraphs, so a
 * grouped conversion round-trips text and levels exactly. */
export function convertSmartArtToParagraphs(shape: SlideShape): Partial<SlideShape> | null {
  if (shape.kind !== 'smartart' || shape.smartArtItems.length === 0) return null;
  const lines: string[] = [];
  const listLevels: number[] = [];
  shape.smartArtItems.forEach((item, itemIndex) => {
    const baseLevel = Math.min(8, Math.max(0, shape.smartArtItemLevels[itemIndex] ?? 0));
    item.split('\n').forEach((raw, lineIndex) => {
      const indent = raw.match(/^ +/)?.[0].length ?? 0;
      const text = raw.trim();
      if (!text) return;
      lines.push(text);
      listLevels.push(
        lineIndex === 0 ? baseLevel : Math.min(8, Math.max(baseLevel + 1, indent / 2)),
      );
    });
  });
  if (lines.length === 0) return null;
  return {
    kind: 'text',
    text: lines.join('\n'),
    listLevels,
    listType: shape.listType === 'none' ? 'bullet' : shape.listType,
  };
}
