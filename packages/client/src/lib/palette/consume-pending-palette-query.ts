import { PENDING_PALETTE_QUERY_KEY } from './palette-open-request';

export function consumePendingPaletteQuery(): string | null {
  try {
    const query = sessionStorage.getItem(PENDING_PALETTE_QUERY_KEY);
    if (query === null) return null;
    sessionStorage.removeItem(PENDING_PALETTE_QUERY_KEY);
    return query;
  } catch {
    // sessionStorage unavailable (private mode): no pending request to consume.
    return null;
  }
}
