import { SCHEMATIC_ITEM_KINDS, type SchematicItemKind } from './schematic-editor-types';

/** Junk-tolerant selection filter; empty result means "all kinds". */
export function normalizeSelectionFilter(input: unknown): SchematicItemKind[] {
  if (!Array.isArray(input)) return [];
  const kinds = input.filter((entry): entry is SchematicItemKind =>
    SCHEMATIC_ITEM_KINDS.includes(entry as SchematicItemKind),
  );
  return [...new Set(kinds)];
}
