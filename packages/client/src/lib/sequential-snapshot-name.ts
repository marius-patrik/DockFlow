import { snapshotExtension } from './snapshot-extension';
import { expandFilenamePattern } from './video-preferences';
import type { SnapshotFormat } from './video-snapshot';

/**
 * Sequential snapshot filename: expand the pattern, and when the
 * name already exists in the save folder bump {seq} until free —
 * VLC-style sequential naming that never overwrites. A pattern
 * without {seq} gets a -2/-3 suffix on collision instead.
 */
export function sequentialSnapshotName(
  pattern: string,
  tokens: { title: string; positionSec: number; date?: Date },
  format: SnapshotFormat,
  existingNames: Iterable<string>,
): string {
  const existing = new Set([...existingNames].map((name) => name.toLowerCase()));
  const extension = snapshotExtension(format);
  for (let sequence = 1; sequence <= 9999; sequence++) {
    const base = expandFilenamePattern(pattern, { ...tokens, sequence });
    const candidate = pattern.includes('{seq}')
      ? `${base}.${extension}`
      : sequence === 1
        ? `${base}.${extension}`
        : `${base}-${sequence}.${extension}`;
    if (!existing.has(candidate.toLowerCase())) return candidate;
  }
  return `${expandFilenamePattern(pattern, { ...tokens, sequence: 9999 })}-${Date.now()}.${extension}`;
}
