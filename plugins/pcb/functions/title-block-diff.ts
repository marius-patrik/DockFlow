import type { PageSetup } from './schematic-graphics';

/** Field names whose values differ between two page setups. */
export function titleBlockDiff(before: PageSetup, after: PageSetup): string[] {
  const changed: string[] = [];
  if (before.paper !== after.paper) changed.push('paper');
  if (before.portrait !== after.portrait) changed.push('portrait');
  if (before.marginsMm !== after.marginsMm) changed.push('marginsMm');
  for (const field of ['title', 'date', 'revision', 'company'] as const) {
    if (before.titleBlock[field] !== after.titleBlock[field]) changed.push(field);
  }
  if (before.titleBlock.comments.join('\n') !== after.titleBlock.comments.join('\n')) {
    changed.push('comments');
  }
  return changed;
}
