import type { PageSetup } from '@dockflow/lib/document-types';
import { atom } from '@dockflow/lib/pcb/atom';
import { formatNumber } from '@dockflow/lib/pcb/format-number';
import { list } from '@dockflow/lib/pcb/list';
import type { SList } from '@dockflow/lib/pcb/sexpr';
import { str } from '@dockflow/lib/pcb/str';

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
