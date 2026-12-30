import type { FindOptions } from '@dockflow/plugin-slide/functions/slide-editing';
import { matchOffsets } from './slide-editing-match-offsets';

/** Split text into plain/highlighted segments for canvas find marks. */
export function highlightSegments(
  text: string,
  query: string,
  options: FindOptions = {},
): { text: string; match: boolean }[] {
  const offsets = matchOffsets(text, query, options);
  if (offsets.length === 0) return [{ text, match: false }];
  const segments: { text: string; match: boolean }[] = [];
  let cursor = 0;
  for (const at of offsets) {
    if (at > cursor) segments.push({ text: text.slice(cursor, at), match: false });
    segments.push({ text: text.slice(at, at + query.length), match: true });
    cursor = at + query.length;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments;
}
