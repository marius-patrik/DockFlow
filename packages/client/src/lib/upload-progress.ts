import type { ChunkedUploadPlan, UploadProgress } from './music-upload';

/** Resume accounting: what the server acked versus what remains. */
export function uploadProgress(
  plan: ChunkedUploadPlan,
  ackedIndexes: Iterable<number>,
): UploadProgress {
  const planned = new Map(plan.chunks.map((chunk) => [chunk.index, chunk]));
  const received = new Set<number>();
  const unknown = new Set<number>();
  for (const index of ackedIndexes) {
    if (planned.has(index)) received.add(index);
    else if (Number.isInteger(index)) unknown.add(index);
  }
  const receivedIndexes = [...received].sort((a, b) => a - b);
  const missingIndexes = plan.chunks
    .map((chunk) => chunk.index)
    .filter((index) => !received.has(index));
  const receivedBytes = receivedIndexes.reduce(
    (sum, index) => sum + (planned.get(index)?.length ?? 0),
    0,
  );
  const complete = plan.refusal === null && missingIndexes.length === 0;
  const percent = complete
    ? 100
    : plan.sizeBytes > 0
      ? Math.round((receivedBytes / plan.sizeBytes) * 1000) / 10
      : 0;
  return {
    receivedIndexes,
    missingIndexes,
    unknownIndexes: [...unknown].sort((a, b) => a - b),
    receivedBytes,
    totalBytes: plan.sizeBytes,
    percent,
    nextIndex: missingIndexes[0] ?? null,
    complete,
  };
}
