import type { Schematic } from '../schematic';
import { flatten } from './flatten';
import type { IntersheetRef } from './intersheet-ref';

/** Auto-generated intersheet references for global/hierarchical labels. */
export function intersheetRefs(root: Schematic): IntersheetRef[] {
  const flat = flatten(root);
  const occurrences = new Map<
    string,
    Array<{ sheet: string; page: string; path: string; kind: string }>
  >();
  for (const entry of flat) {
    for (const label of entry.sheet.labels) {
      if (label.kind === 'label') continue;
      const list = occurrences.get(label.text) ?? [];
      list.push({ sheet: entry.name, page: entry.page, path: entry.path, kind: label.kind });
      occurrences.set(label.text, list);
    }
    if (entry.instance && entry.parentPath !== null) {
      const parentEntry = flat.find((candidate) => candidate.path === entry.parentPath);
      for (const pin of entry.instance.pins) {
        const list = occurrences.get(pin.name) ?? [];
        list.push({
          sheet: parentEntry?.name ?? 'Root',
          page: parentEntry?.page ?? '1',
          path: entry.parentPath,
          kind: 'sheet_pin',
        });
        occurrences.set(pin.name, list);
      }
    }
  }
  const refs: IntersheetRef[] = [];
  for (const [label, list] of occurrences) {
    for (const occurrence of list) {
      const targets = list.filter((candidate) => candidate.path !== occurrence.path);
      if (!targets.length) continue;
      refs.push({
        label,
        kind: occurrence.kind,
        fromSheet: occurrence.sheet,
        fromPage: occurrence.page,
        reference: `[${[...new Set(targets.map((target) => target.page))].join(',')}]`,
        targets: targets.map(({ sheet, page, path }) => ({ sheet, page, path })),
      });
    }
  }
  return refs.sort((a, b) => a.label.localeCompare(b.label));
}
