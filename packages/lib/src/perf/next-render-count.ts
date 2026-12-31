/**
 * Chunked mounting for variable-height long lists (UX checklist
 * §10, TODO row 45): search results cannot use fixed-pitch
 * windowing (context lines and replace previews change row height),
 * so matches mount in chunks as the reader scrolls. Appending below
 * the viewport never moves the scroll anchor, and highlight
 * rendering spreads across frames instead of one jank burst.
 */
export const RENDER_CHUNK = 60;

export function nextRenderCount(current: number, total: number, chunk = RENDER_CHUNK): number {
  const safeTotal = Math.max(0, Math.floor(total) || 0);
  const safeChunk = Math.max(1, Math.floor(chunk) || RENDER_CHUNK);
  const safeCurrent = Math.max(0, Math.floor(current) || 0);
  return Math.min(safeTotal, safeCurrent + safeChunk);
}
