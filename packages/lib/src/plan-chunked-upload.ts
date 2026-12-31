// --- Chunked upload ----------------------------------------------------------

export function planChunkedUpload(input: {
  sizeBytes: number;
  chunkBytes?: number | undefined;
  received?: Array<{ start: number; end: number }> | undefined;
}): {
  sizeBytes: number;
  chunkBytes: number;
  chunkCount: number;
  missing: Array<{ index: number; start: number; end: number }>;
  receivedBytes: number;
  resumeOffset: number;
  complete: boolean;
} {
  const sizeBytes = Math.max(0, Math.floor(input.sizeBytes) || 0);
  const chunkBytes = Math.max(
    64 * 1024,
    Math.min(64 * 1024 * 1024, Math.floor(input.chunkBytes ?? 4 * 1024 * 1024) || 4 * 1024 * 1024),
  );
  const chunkCount = sizeBytes === 0 ? 0 : Math.ceil(sizeBytes / chunkBytes);
  const ranges = (input.received ?? [])
    .map((range) => ({
      start: Math.max(0, Math.min(sizeBytes, Math.floor(range?.start) || 0)),
      end: Math.max(0, Math.min(sizeBytes, Math.floor(range?.end) || 0)),
    }))
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start);
  const merged: Array<{ start: number; end: number }> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  const receivedBytes = merged.reduce((sum, range) => sum + (range.end - range.start), 0);
  const covered = (start: number, end: number) =>
    merged.some((range) => range.start <= start && range.end >= end);
  const missing: Array<{ index: number; start: number; end: number }> = [];
  for (let index = 0; index < chunkCount; index += 1) {
    const start = index * chunkBytes;
    const end = Math.min(sizeBytes, start + chunkBytes);
    if (!covered(start, end)) missing.push({ index, start, end });
  }
  let resumeOffset = sizeBytes;
  let cursor = 0;
  for (const range of merged) {
    if (range.start > cursor) {
      resumeOffset = cursor;
      break;
    }
    cursor = Math.max(cursor, range.end);
    resumeOffset = cursor;
  }
  if (merged.length === 0) resumeOffset = 0;
  return {
    sizeBytes,
    chunkBytes,
    chunkCount,
    missing,
    receivedBytes,
    resumeOffset,
    complete: sizeBytes > 0 && missing.length === 0,
  };
}
