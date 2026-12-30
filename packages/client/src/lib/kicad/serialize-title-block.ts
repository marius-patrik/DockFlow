import { atom } from './atom';
import type { TitleBlock } from './library-files';
import { list } from './list';
import { serializeSexpr } from './serialize-sexpr';
import { str } from './str';

export function serializeTitleBlock(block: TitleBlock): string {
  const paper = list(
    atom('paper'),
    str(block.paper),
    ...(block.portrait ? [atom('portrait')] : []),
  );
  const titleBlock = list(
    atom('title_block'),
    ...(block.title ? [list(atom('title'), str(block.title))] : []),
    ...(block.date ? [list(atom('date'), str(block.date))] : []),
    ...(block.revision ? [list(atom('rev'), str(block.revision))] : []),
    ...(block.company ? [list(atom('company'), str(block.company))] : []),
    ...block.comments.flatMap((comment, index) =>
      comment ? [list(atom('comment'), atom(index + 1), str(comment))] : [],
    ),
  );
  return `${serializeSexpr(paper)}\n${serializeSexpr(titleBlock)}\n`;
}
