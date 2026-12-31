import { atom } from '../atom';
import { formatNumber } from '../format-number';
import { list } from '../list';
import type { SList } from '../sexpr';
import { str } from '../str';
import type { PageSetup } from './schematic-graphics-types';

export function pageSetupToSexpr(setup: PageSetup): SList[] {
  const tb = setup.titleBlock;
  const nodes = [
    list(atom('paper'), str(setup.paper), ...(setup.portrait ? [atom('portrait')] : [])),
  ];
  if (tb.title || tb.date || tb.revision || tb.company || tb.comments.some(Boolean)) {
    nodes.push(
      list(
        atom('title_block'),
        ...(tb.title ? [list(atom('title'), str(tb.title))] : []),
        ...(tb.date ? [list(atom('date'), str(tb.date))] : []),
        ...(tb.revision ? [list(atom('rev'), str(tb.revision))] : []),
        ...(tb.company ? [list(atom('company'), str(tb.company))] : []),
        ...tb.comments.flatMap((c, i) => (c ? [list(atom('comment'), atom(i + 1), str(c))] : [])),
      ),
    );
  }
  if (setup.marginsMm !== 10)
    nodes.push(list(atom('dockflow_page_margins'), atom(formatNumber(setup.marginsMm))));
  return nodes;
}
