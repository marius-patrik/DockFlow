import type { PageSetup } from '@dockflow/lib/document-types';
import { childList } from '@dockflow/lib/pcb/child-list';
import { childLists } from '@dockflow/lib/pcb/child-lists';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import { normalizePageSetup } from '@dockflow/lib/pcb/schematic-graphics/normalize-page-setup';
import { num } from '@dockflow/lib/pcb/schematic-graphics/num';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function parsePageSetup(root: SList): PageSetup {
  const paper = childList(root, 'paper');
  const block = childList(root, 'title_block');
  const field = (h: string) => (block ? (scalarAt(childList(block, h) ?? block, 1) ?? '') : '');
  const comments: string[] = [];
  if (block)
    for (const c of childLists(block, 'comment')) {
      const i = Math.max(0, num(c, 1, comments.length + 1) - 1);
      while (comments.length < i) comments.push('');
      comments[i] = scalarAt(c, 2) ?? '';
    }
  return normalizePageSetup({
    paper: (paper && scalarAt(paper, 1)) || 'A4',
    portrait: paper?.items.some((i) => i.kind === 'atom' && i.value === 'portrait') ?? false,
    marginsMm: num(childList(root, 'dockflow_page_margins'), 1, 10),
    titleBlock: {
      title: field('title'),
      date: field('date'),
      revision: field('rev'),
      company: field('company'),
      comments,
    },
  });
}
