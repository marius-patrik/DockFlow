import { etagFor } from './etag-for';
import type { RangeResolution } from './video-pipeline';

export function resolveRangeRequest(input: {
  sizeBytes: number;
  mtimeMs: number;
  range?: string | null;
  ifRange?: string | null;
  ifNoneMatch?: string | null;
}): RangeResolution {
  const size = Math.max(0, Math.floor(input.sizeBytes));
  const etag = etagFor(size, input.mtimeMs);
  const full: RangeResolution = { status: 200, start: 0, end: Math.max(0, size - 1), etag };
  if (input.ifNoneMatch && (input.ifNoneMatch.trim() === etag || input.ifNoneMatch.trim() === '*'))
    return { status: 304, start: 0, end: 0, etag };
  if (!input.range) return full;
  if (input.ifRange && input.ifRange.trim() !== etag) return full;
  const match = /^bytes=(\d*)-(\d*)$/.exec(input.range.trim());
  if (!match || (match[1] === '' && match[2] === '')) return full;
  if (size === 0) return { status: 416, start: 0, end: 0, etag };
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return { status: 416, start: 0, end: 0, etag };
    return { status: 206, start: Math.max(0, size - suffix), end: size - 1, etag };
  }
  const start = Number(match[1]);
  if (!Number.isFinite(start) || start >= size) return { status: 416, start: 0, end: 0, etag };
  const requestedEnd = match[2] === '' ? size - 1 : Number(match[2]);
  if (!Number.isFinite(requestedEnd) || requestedEnd < start)
    return { status: 416, start: 0, end: 0, etag };
  return { status: 206, start, end: Math.min(requestedEnd, size - 1), etag };
}
