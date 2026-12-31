import type { SubdocumentEntry } from '@dockflow/lib/document-types';
import { normalizeSubdocuments } from './normalize-subdocuments';
import type { SubdocumentOp } from './sections';

export function applySubdocumentOp(
  list: SubdocumentEntry[],
  op: SubdocumentOp,
): SubdocumentEntry[] {
  const entries = normalizeSubdocuments(list);
  switch (op.kind) {
    case 'insert': {
      const at = Math.min(entries.length, Math.max(0, op.at ?? entries.length));
      entries.splice(at, 0, {
        id: `sub-${entries.length + 1}-${op.path.length}`,
        path: op.path.slice(0, 500),
        title: (op.title ?? op.path).slice(0, 200),
        expanded: true,
        locked: false,
      });
      return normalizeSubdocuments(entries);
    }
    case 'expand':
    case 'collapse':
    case 'lock':
    case 'unlock':
      return entries.map((entry) =>
        entry.id === op.id
          ? {
              ...entry,
              expanded:
                op.kind === 'expand' ? true : op.kind === 'collapse' ? false : entry.expanded,
              locked: op.kind === 'lock' ? true : op.kind === 'unlock' ? false : entry.locked,
            }
          : entry,
      );
    case 'remove':
      return entries.filter((entry) => entry.id !== op.id || entry.locked);
    case 'merge': {
      const merging = entries.filter((entry) => op.ids.includes(entry.id));
      if (merging.length < 2) return entries;
      const first = merging[0] as SubdocumentEntry;
      const merged: SubdocumentEntry = {
        ...first,
        title: merging
          .map((entry) => entry.title)
          .join(' + ')
          .slice(0, 200),
        locked: merging.some((entry) => entry.locked),
      };
      let placed = false;
      return entries.flatMap((entry) => {
        if (!op.ids.includes(entry.id)) return [entry];
        if (placed) return [];
        placed = true;
        return [merged];
      });
    }
    case 'split': {
      const target = entries.find((entry) => entry.id === op.id);
      if (!target || target.locked || op.paths.length < 2) return entries;
      return entries.flatMap((entry) =>
        entry.id !== op.id
          ? [entry]
          : op.paths.slice(0, 50).map((path, i) => ({
              id: `${entry.id}-${i + 1}`,
              path: path.slice(0, 500),
              title: path.slice(0, 200),
              expanded: entry.expanded,
              locked: false,
            })),
      );
    }
    case 'relink':
      return entries.map((entry) =>
        entry.id === op.id ? { ...entry, path: op.path.slice(0, 500) } : entry,
      );
  }
}
