import type { Schematic } from '../schematic';
import { clone } from './clone';

/** Rename a hierarchical label; matching sheet pins in parents follow. */
export function renameHierarchicalLabel(
  root: Schematic,
  file: string,
  labelUuid: string,
  name: string,
): Schematic {
  const next = clone(root);
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Label name is required');
  const documents: Schematic[] = [next, ...Object.values(next.subsheets)];
  let oldName: string | null = null;
  for (const document of documents) {
    for (const label of document.labels) {
      if (label.uuid === labelUuid && label.kind === 'hierarchical_label') {
        oldName = label.text;
        label.text = trimmed;
      }
    }
  }
  if (oldName === null) throw new Error('Hierarchical label not found');
  for (const document of documents) {
    for (const sheet of document.sheets) {
      if (sheet.file !== file) continue;
      for (const pin of sheet.pins) if (pin.name === oldName) pin.name = trimmed;
    }
  }
  return next;
}
