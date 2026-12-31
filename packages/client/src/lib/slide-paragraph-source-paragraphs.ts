import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import type { SourceParagraph } from '@dockflow/plugin-slide/functions/slide-paragraph';
import { lineLevel } from './line-level';

/** Non-blank paragraphs with levels. A leading tab run counts as level
 * when no explicit list levels are stored (pasted outlines); a typed
 * marker matching the active list type is stripped so it is not doubled. */
export function sourceParagraphs(shape: SlideShape): SourceParagraph[] {
  const hasLevels = shape.listLevels.some((level) => level > 0);
  const paragraphs: SourceParagraph[] = [];
  shape.text.split('\n').forEach((raw, index) => {
    const tabLevel = raw.match(/^\t+/)?.[0].length ?? 0;
    let text = raw.trim();
    if (!text) return;
    if (shape.listType === 'bullet' && shape.bulletChar && text.startsWith(shape.bulletChar)) {
      text = text.slice(shape.bulletChar.length).trim();
    } else if (shape.listType === 'number') {
      text = text.replace(/^(?:\(\d+\)|\d+[.)]|[a-zA-Z][.)]|[ivxIVX]+[.)])\s+/, '');
    }
    if (!text) return;
    const level = hasLevels ? lineLevel(shape, index) : Math.min(8, tabLevel);
    paragraphs.push({ text, level });
  });
  if (paragraphs.length === 0) return paragraphs;
  const shallowest = Math.min(...paragraphs.map((p) => p.level));
  return paragraphs.map((p) => ({ ...p, level: p.level - shallowest }));
}
