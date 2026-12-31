import { atom } from './atom';
import { formatNumber } from './format-number';
import type { Worksheet, WorksheetItem } from './library-files';
import { list } from './list';
import { serializeSexpr } from './serialize-sexpr';
import type { SList } from './sexpr';
import { str } from './str';

export function serializeWorksheet(sheet: Worksheet): string {
  const xy = (head: string, p: [number, number]) =>
    list(atom(head), atom(formatNumber(p[0])), atom(formatNumber(p[1])));
  const itemNode = (item: WorksheetItem): SList => {
    const name = item.name ? [list(atom('name'), str(item.name))] : [];
    const comment = item.comment ? [list(atom('comment'), str(item.comment))] : [];
    if (item.kind === 'tbtext') {
      return list(
        atom('tbtext'),
        str(item.text ?? ''),
        ...name,
        xy('pos', item.start),
        ...(item.repeat ? [list(atom('repeat'), atom(item.repeat))] : []),
        ...(item.incrx ? [list(atom('incrx'), atom(formatNumber(item.incrx)))] : []),
        ...(item.incry ? [list(atom('incry'), atom(formatNumber(item.incry)))] : []),
        list(
          atom('font'),
          ...(item.fontSize
            ? [
                list(
                  atom('size'),
                  atom(formatNumber(item.fontSize[0] ?? 0)),
                  atom(formatNumber(item.fontSize[1] ?? 0)),
                ),
              ]
            : []),
          ...(item.bold ? [list(atom('bold'))] : []),
          ...(item.italic ? [list(atom('italic'))] : []),
        ),
        ...(item.justify ? [list(atom('justify'), atom(item.justify))] : []),
        ...comment,
      );
    }
    return list(atom(item.kind), ...name, xy('start', item.start), xy('end', item.end), ...comment);
  };
  return `${serializeSexpr(
    list(
      atom('page_layout'),
      list(
        atom('setup'),
        ...Object.entries(sheet.setup).map(([key, value]) =>
          list(atom(key), atom(formatNumber(value))),
        ),
      ),
      ...sheet.items.map(itemNode),
    ),
  )}\n`;
}
