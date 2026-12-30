import { copyToClipboard } from './copy-to-clipboard';
import type { Schematic } from './schematic';
import type { ClipboardCounts, SchematicClipboard } from './schematic-clipboard';
import { deleteSelection } from './schematic-editor';

export function cutToClipboard(
  schematic: Schematic,
  uuids: string[],
): { payload: SchematicClipboard; counts: ClipboardCounts; schematic: Schematic } {
  const { payload, counts } = copyToClipboard(schematic, uuids);
  return { payload, counts, schematic: deleteSelection(schematic, uuids) };
}
