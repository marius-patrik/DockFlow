import type { VectorDocument } from './model';
import type { HistoryState } from './selection-transform';

/** Push the pre-change document under a step name; redo is invalidated. */
export function historyPush(
  history: HistoryState,
  label: string,
  document: VectorDocument,
): HistoryState {
  return {
    ...history,
    past: [...history.past, { label, document }].slice(-history.limit),
    future: [],
  };
}
