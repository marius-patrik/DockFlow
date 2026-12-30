import { TOC_LEADERS, TOC_STYLES, type TocOptions } from './references';
import { clamp } from './references-clamp';
import { oneOf } from './references-one-of';
import { str } from './references-str';

export function normalizeTocOptions(value: unknown): TocOptions {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    style: oneOf(v.style, TOC_STYLES, 'classic'),
    levels: Math.round(clamp(v.levels, 1, 9, 3)),
    showPageNumbers: v.showPageNumbers !== false,
    rightAlignPageNumbers: v.rightAlignPageNumbers !== false,
    leader: oneOf(v.leader, TOC_LEADERS, 'dots'),
    hyperlinks: v.hyperlinks === true,
    useOutlineLevels: v.useOutlineLevels !== false,
    title: str(v.title, 200) || 'Contents',
  };
}
