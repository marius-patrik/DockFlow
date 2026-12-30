import type { AltTextTarget, ReadingOrderEntry } from './accessibility-model';
import { collectAltTextTargets } from './collect-alt-text-targets';
import { headingLevel } from './heading-level';
import { kindLabel } from './kind-label';
import { nodeText } from './node-text';
import { topBlocks } from './top-blocks';

/** The sequence a screen reader announces: document order, decorative skipped. */
export function readingOrder(doc: unknown): ReadingOrderEntry[] {
  const targets = collectAltTextTargets(doc);
  const byBlock = new Map<number, AltTextTarget[]>();
  for (const target of targets) {
    const list = byBlock.get(target.blockIndex) ?? [];
    list.push(target);
    byBlock.set(target.blockIndex, list);
  }
  const entries: ReadingOrderEntry[] = [];
  topBlocks(doc).forEach((block, blockIndex) => {
    const level = headingLevel(block);
    const text = nodeText(block).trim();
    if (block.type === 'table') {
      const rows = (block.content ?? []).filter((row) => row.type === 'tableRow');
      const cols = rows[0]?.content?.length ?? 0;
      const header = rows[0] ? nodeText(rows[0]).trim() : '';
      entries.push({
        blockIndex,
        kind: 'table',
        label: `Table, ${rows.length} rows, ${cols} columns${header ? `: ${header.slice(0, 80)}` : ''}`,
        floating: false,
      });
    } else if (level) {
      entries.push({
        blockIndex,
        kind: 'heading',
        label: `Heading ${level}: ${text || '(empty)'}`,
        floating: false,
      });
    } else if (block.type === 'bulletList' || block.type === 'orderedList') {
      entries.push({
        blockIndex,
        kind: 'list',
        label: `List, ${(block.content ?? []).length} items`,
        floating: false,
      });
    } else if (text) {
      entries.push({ blockIndex, kind: 'text', label: text.slice(0, 160), floating: false });
    }
    for (const target of byBlock.get(blockIndex) ?? []) {
      if (target.kind === 'table' || target.alt.decorative) continue;
      entries.push({
        blockIndex,
        kind: 'object',
        label: `${kindLabel(target.kind)}: ${target.alt.description || target.alt.title || '(no alt text)'}`,
        floating: target.floating,
      });
    }
  });
  return entries;
}
