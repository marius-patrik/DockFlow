import type { VectorDocument } from './model';
import type { HistoryState } from './selection-transform';

export function historyUndo(
  history: HistoryState,
  current: VectorDocument,
): { history: HistoryState; document: VectorDocument; label: string } | null {
  const entry = history.past[history.past.length - 1];
  if (!entry) return null;
  return {
    history: {
      ...history,
      past: history.past.slice(0, -1),
      future: [{ label: entry.label, document: current }, ...history.future],
    },
    document: entry.document,
    label: entry.label,
  };
}
