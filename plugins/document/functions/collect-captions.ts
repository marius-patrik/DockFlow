import type { TiptapNode } from '@dockflow/lib/document-types';
import { normalizeCaption } from './normalize-caption';
import { noteMark } from './note-mark';
import type { Caption } from './references';
import { clamp } from './references-clamp';
import { walkNodes } from './walk-nodes';

export function collectCaptions(doc: TiptapNode): Caption[] {
  const captions: Caption[] = [];
  const counters = new Map<string, number>();
  let chapter = 0;
  walkNodes(doc, (node) => {
    if (node.type === 'heading' && Math.round(clamp(node.attrs?.level, 1, 6, 1)) === 1) {
      chapter += 1;
    }
    if (node.type !== 'documentCaption') return;
    const base = normalizeCaption(node.attrs);
    const number = (counters.get(base.label) ?? 0) + 1;
    counters.set(base.label, number);
    const formatted =
      base.numberFormat === 'decimal'
        ? String(number)
        : noteMark(number - 1, base.numberFormat === 'letter' ? 'letter' : base.numberFormat);
    const numberPart =
      base.includeChapter && chapter > 0
        ? `${chapter}${base.chapterSeparator}${formatted}`
        : formatted;
    const display = base.excludeLabel
      ? `${numberPart}${base.text ? `: ${base.text}` : ''}`
      : `${base.label} ${numberPart}${base.text ? `: ${base.text}` : ''}`;
    captions.push({ ...base, display, number, chapter });
  });
  return captions;
}
