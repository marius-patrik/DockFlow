import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { formatListNumber } from './format-list-number';
import { lineLevel } from './line-level';
import { type ParagraphLine } from '@dockflow/plugin-slide/functions/slide-paragraph';

/** Lines with levels and computed markers. Numbering counters run per
 * level; a shallower line resets deeper counters (PowerPoint behaviour).
 * Blank lines carry no marker and do not advance numbering. */
export function paragraphLines(shape: SlideShape): ParagraphLine[] {
  const counters = new Array<number>(9).fill(0);
  return shape.text.split('\n').map((text, index) => {
    const level = lineLevel(shape, index);
    let marker = '';
    if (text.trim() && shape.listType === 'bullet') {
      marker = shape.bulletChar || '•';
    } else if (text.trim() && shape.listType === 'number') {
      counters[level] = (counters[level] ?? 0) + 1;
      for (let deeper = level + 1; deeper < counters.length; deeper++) counters[deeper] = 0;
      const n = shape.numberStart + (counters[level] ?? 0) - 1;
      marker = formatListNumber(n, shape.numberStyle, shape.numberFormat);
    }
    return { index, text, level, marker };
  });
}
