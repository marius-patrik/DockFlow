import { toast } from '@dockflow/lib/components/ui/toast';
import type { BatchItemResult } from './run-batch';
import { summarizeBatch } from './summarize-batch';

/**
 * Partial-failure surface (UX §3): multi-item work reports per-item
 * results and offers retry-failed, which re-runs only the failures.
 * Returns the failed items so callers can keep them queued.
 */
export function reportBatchOutcome<T>(input: {
  results: readonly BatchItemResult<T>[];
  labelOf: (item: T) => string;
  successTitle: (count: number) => string;
  partialTitle: (succeeded: number, failed: number) => string;
  retryFailedLabel: string;
  onRetryFailed: (failed: T[]) => void;
}): T[] {
  const summary = summarizeBatch(input.results);
  const failedItems = summary.failed.map((f) => f.item);
  if (summary.failed.length === 0) {
    if (summary.succeeded.length > 0) {
      toast.add({ type: 'success', title: input.successTitle(summary.succeeded.length) });
    }
    return failedItems;
  }
  toast.add({
    type: summary.allFailed ? 'error' : 'warning',
    title: input.partialTitle(summary.succeeded.length, summary.failed.length),
    description: summary.failed.map((f) => `${input.labelOf(f.item)}: ${f.error}`).join('\n'),
    actionProps: {
      children: input.retryFailedLabel,
      onClick: () => input.onRetryFailed(failedItems),
    },
  });
  return failedItems;
}
