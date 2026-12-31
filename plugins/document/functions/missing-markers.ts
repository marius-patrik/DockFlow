import type { DocumentFixture } from './verification';

/** Markers from `expectedText` absent from `text` (round-trip loss). */
export function missingMarkers(item: DocumentFixture, text: string): string[] {
  const haystack = text.replace(/\s+/g, ' ');
  return item.expectedText.filter((marker) => !haystack.includes(marker));
}
