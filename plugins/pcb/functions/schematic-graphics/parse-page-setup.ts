import { childList } from '../child-list';
import { childLists } from '../child-lists';
import { scalarAt } from '../scalar-at';
import type { SList } from '../sexpr';
import { normalizePageSetup } from './normalize-page-setup';
import { num } from './num';
import type { PageSetup } from './schematic-graphics-types';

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
