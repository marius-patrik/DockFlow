import { atom } from './atom';
import type { LibraryKind, LibraryTableEntry } from './library-manager';
import { tableHead } from './library-manager-table-head';
import { list } from './list';
import { serializeSexpr } from './serialize-sexpr';
import { str } from './str';

export function serializeLibraryTable(entries: LibraryTableEntry[], kind: LibraryKind): string {
  const libs = entries
    .filter((entry) => entry.kind === kind)
    .map((entry) =>
      list(
        atom('lib'),
        list(atom('name'), str(entry.nickname)),
        list(atom('type'), str(entry.type)),
        list(atom('uri'), str(entry.uri)),
        list(atom('options'), str(entry.options)),
        list(atom('descr'), str(entry.description)),
        ...(entry.visible ? [] : [list(atom('disabled'), atom('yes'))]),
      ),
    );
  return `${serializeSexpr(list(atom(tableHead(kind)), ...libs))}\n`;
}
