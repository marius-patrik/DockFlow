import { childList } from './child-list';
import { childLists } from './child-lists';
import type { TitleBlock } from './library-files';
import { num } from './library-files-num';
import { parseSexpr } from './parse-sexpr';
import { scalarAt } from './scalar-at';

/** Parse `(paper ...)` + `(title_block ...)` nodes from a sheet/board text. */
export function parseTitleBlock(text: string): TitleBlock {
  const root = parseSexpr(text);
  const paper = childList(root, 'paper');
  const block = childList(root, 'title_block');
  const field = (head: string) =>
    block ? (scalarAt(childList(block, head) ?? block, 1) ?? '') : '';
  const comments: string[] = [];
  if (block) {
    for (const comment of childLists(block, 'comment')) {
      const index = num(comment, 1, comments.length + 1) - 1;
      while (comments.length < index) comments.push('');
      comments[index] = scalarAt(comment, 2) ?? '';
    }
  }
  return {
    paper: (paper && scalarAt(paper, 1)) || 'A4',
    portrait: paper?.items.some((i) => i.kind === 'atom' && i.value === 'portrait') ?? false,
    title: field('title'),
    date: field('date'),
    revision: field('rev'),
    company: field('company'),
    comments,
  };
}
