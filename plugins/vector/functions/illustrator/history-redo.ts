import type { VectorDocument } from './model';
import type { HistoryState } from './selection-transform';

export function historyRedo(
  history: HistoryState,
  current: VectorDocument,
): { history: HistoryState; document: VectorDocument; label: string } | null {
  const entry = history.future[0];
  if (!entry) return null;
  return {
    history: {
      ...history,
      past: [...history.past, { label: entry.label, document: current }],
      future: history.future.slice(1),
    },
    document: entry.document,
    label: entry.label,
  };
}
