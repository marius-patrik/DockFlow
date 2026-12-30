import type { BatchItemResult } from './run-batch';

/** Batch summary (UX §3): partial failure is its own reported outcome. */
export interface BatchSummary<T> {
  succeeded: T[];
  failed: { item: T; error: string }[];
  partial: boolean;
  allFailed: boolean;
}

export function summarizeBatch<T>(results: readonly BatchItemResult<T>[]): BatchSummary<T> {
  const succeeded = results.filter((r) => r.ok).map((r) => r.item);
  const failed = results
    .filter((r): r is Extract<BatchItemResult<T>, { ok: false }> => !r.ok)
    .map((r) => ({ item: r.item, error: r.error }));
  return {
    succeeded,
    failed,
    partial: succeeded.length > 0 && failed.length > 0,
    allFailed: succeeded.length === 0 && failed.length > 0,
  };
}
