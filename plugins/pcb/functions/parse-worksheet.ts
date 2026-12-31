import { childList } from './child-list';
import { headOf } from './head-of';
import type { Worksheet, WorksheetItem } from './library-files';
import { num } from './library-files-num';
import { parseSexpr } from './parse-sexpr';
import { scalarAt } from './scalar-at';
import type { SList } from './sexpr';

const point = (node: SList | undefined): [number, number] => [num(node, 1), num(node, 2)];

export function parseWorksheet(text: string): Worksheet {
  const root = parseSexpr(text);
  if (headOf(root) !== 'page_layout') {
    throw new Error('Not a .kicad_wks file: root node must be page_layout');
  }
  const sheet: Worksheet = { setup: {}, items: [] };
  for (const child of root.items.slice(1)) {
    const head = headOf(child);
    if (child.kind !== 'list' || !head) continue;
    if (head === 'setup') {
      for (const entry of child.items.slice(1)) {
        if (entry.kind === 'list' && headOf(entry)) {
          sheet.setup[headOf(entry) as string] = num(entry, 1);
        }
      }
      continue;
    }
    if (!['line', 'rect', 'tbtext', 'polygon', 'bitmap'].includes(head)) continue;
    const item: WorksheetItem = {
      kind: head as WorksheetItem['kind'],
      name: childList(child, 'name') ? (scalarAt(childList(child, 'name') as SList, 1) ?? '') : '',
      start: point(childList(child, 'start') ?? childList(child, 'pos')),
      end: point(childList(child, 'end')),
      comment: childList(child, 'comment')
        ? (scalarAt(childList(child, 'comment') as SList, 1) ?? '')
        : '',
      preserved: [],
    };
    if (head === 'tbtext') {
      item.text = scalarAt(child, 1) ?? '';
      const font = childList(child, 'font');
      const size = font ? childList(font, 'size') : undefined;
      if (size) item.fontSize = [num(size, 1, 1.5), num(size, 2, 1.5)];
      if (font && childList(font, 'bold')) item.bold = true;
      if (font && childList(font, 'italic')) item.italic = true;
      item.justify = scalarAt(childList(child, 'justify') ?? child, 1) ?? undefined;
      const repeat = childList(child, 'repeat');
      if (repeat) item.repeat = num(repeat, 1);
      const incrx = childList(child, 'incrx');
      if (incrx) item.incrx = num(incrx, 1);
      const incry = childList(child, 'incry');
      if (incry) item.incry = num(incry, 1);
    }
    sheet.items.push(item);
  }
  return sheet;
}
