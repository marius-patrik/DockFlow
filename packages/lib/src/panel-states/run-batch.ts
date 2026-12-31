/** Per-item batch outcome (UX §3 partial failure): every item reports. */
export type BatchItemResult<T> = { item: T; ok: true } | { item: T; ok: false; error: string };

export async function runBatch<T>(
  items: readonly T[],
  run: (item: T) => Promise<void>,
): Promise<BatchItemResult<T>[]> {
  const results: BatchItemResult<T>[] = [];
  for (const item of items) {
    try {
      await run(item);
      results.push({ item, ok: true });
    } catch (error) {
      results.push({
        item,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return results;
}
