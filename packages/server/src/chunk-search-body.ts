import { SEARCH_CHUNK_CHARS, SEARCH_CHUNK_OVERLAP } from './search-projection';

/** Split body text into overlapping chunks on whitespace boundaries. */
export function chunkSearchBody(body: string): string[] {
  const text = body.trim();
  if (!text) return [];
  if (text.length <= SEARCH_CHUNK_CHARS) return [text];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + SEARCH_CHUNK_CHARS, text.length);
    if (end < text.length) {
      const boundary = text.lastIndexOf(' ', end);
      if (boundary > start + SEARCH_CHUNK_CHARS / 2) end = boundary;
    }
    chunks.push(text.slice(start, end).trim());
    if (end >= text.length) break;
    start = Math.max(end - SEARCH_CHUNK_OVERLAP, start + 1);
    const nextSpace = text.indexOf(' ', start);
    if (nextSpace > start && nextSpace < end) start = nextSpace + 1;
  }
  return chunks.filter(Boolean);
}
