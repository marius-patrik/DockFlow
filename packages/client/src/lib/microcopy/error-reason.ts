/**
 * The "why" fragment for the error copy template (UX checklist §4,
 * TODO row 39): pulls a human-readable reason out of whatever a
 * mutation rejected with — an Error, a plain string, or a record
 * carrying a message — so callers can pair it with translated
 * what/action/preserved copy instead of toasting the raw message
 * alone. Returns undefined when there is nothing readable to say,
 * and caps the length so a server stack dump never becomes the toast.
 */
const MAX_REASON_LENGTH = 240;

export function errorReason(error: unknown): string | undefined {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : error && typeof error === 'object' && 'message' in error
          ? (error as { message: unknown }).message
          : undefined;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return trimmed.length > MAX_REASON_LENGTH
    ? `${trimmed.slice(0, MAX_REASON_LENGTH - 1).trimEnd()}…`
    : trimmed;
}
