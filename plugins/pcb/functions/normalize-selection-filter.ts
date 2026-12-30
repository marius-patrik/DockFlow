import { BOARD_ITEM_KINDS, type BoardItemKind, type SelectionFilter } from './board-navigation';

/** Junk-tolerant filter normalisation; empty kinds/layers mean all. */
export function normalizeSelectionFilter(raw: unknown): SelectionFilter {
  const obj = (raw ?? {}) as { kinds?: unknown; layers?: unknown };
  const kinds = Array.isArray(obj.kinds)
    ? [
        ...new Set(
          obj.kinds.filter((k): k is BoardItemKind =>
            BOARD_ITEM_KINDS.includes(k as BoardItemKind),
          ),
        ),
      ]
    : [];
  const layers = Array.isArray(obj.layers)
    ? [
        ...new Set(obj.layers.filter((l): l is string => typeof l === 'string' && l.length > 0)),
      ].slice(0, 64)
    : [];
  return { kinds, layers };
}
